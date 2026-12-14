import "server-only";
import { db as defaultDb } from "@/lib/db";
import { Prisma, type ManualProduct, type PrismaClient } from "@/lib/generated/prisma/client";
import { recordChanges, type ChangeEntry } from "@/lib/manual/history";
import { formatDecimalAr, stockText } from "@/lib/manual/numbers";
import { logSync } from "@/lib/sync-log";
import {
  ErpUnavailableError,
  OutOfStockError,
  type CommitSaleInput,
  type ErpClient,
  type ErpProduct,
  type StockLine,
} from "./types";

/** Quién figura en el historial cuando una venta de la tienda descuenta stock. */
export const WEB_SALE_ACTOR = "tienda web";

type Tx = Prisma.TransactionClient;

/** Suma las líneas del mismo SKU y las ordena, para bloquear filas siempre en el mismo orden. */
function mergeLines(lines: StockLine[]): { sku: string; quantity: Prisma.Decimal }[] {
  const bySku = new Map<string, Prisma.Decimal>();
  for (const line of lines) {
    bySku.set(line.sku, (bySku.get(line.sku) ?? new Prisma.Decimal(0)).plus(line.quantity));
  }
  return [...bySku]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([sku, quantity]) => ({ sku, quantity }));
}

const isSellable = (p: Pick<ManualProduct, "active" | "price">) => p.active && p.price.gt(0);

function toErpProduct(p: ManualProduct): ErpProduct {
  return {
    sku: p.sku,
    name: p.name,
    price: p.price.toNumber(),
    listPrice: p.listPrice?.toNumber() ?? null,
    stock: Math.max(0, p.stock.toNumber()),
    unit: p.unit === "kg" ? "kg" : "unidad",
  };
}

/**
 * Descuenta del stock manual lo vendido. Nunca lo deja negativo: si se vendió
 * más de lo cargado, queda en 0 y el historial lo aclara. Devuelve los faltantes.
 */
async function decrementStock(tx: Tx, input: CommitSaleInput): Promise<string[]> {
  const lines = mergeLines(input.lines);
  const skus = lines.map((l) => l.sku);
  const rows = await tx.$queryRaw<{ sku: string; stock: Prisma.Decimal }[]>`
    SELECT "sku", "stock" FROM "ManualProduct"
    WHERE "sku" = ANY(${skus}::text[])
    ORDER BY "sku"
    FOR UPDATE`;
  const current = new Map(rows.map((r) => [r.sku, new Prisma.Decimal(r.stock)]));

  const shortfalls: string[] = [];
  const changes: ChangeEntry[] = [];
  const updates: { sku: string; stock: string }[] = [];
  for (const { sku, quantity } of lines) {
    const stock = current.get(sku);
    if (!stock) {
      shortfalls.push(`${sku} sin carga manual`);
      continue;
    }
    const wanted = stock.minus(quantity);
    const next = wanted.isNegative() ? new Prisma.Decimal(0) : wanted;
    let note: string | null = null;
    if (wanted.isNegative()) {
      const missing = formatDecimalAr(wanted.negated(), 0, 3);
      note = `Se vendieron ${formatDecimalAr(quantity, 0, 3)} con ${formatDecimalAr(stock, 0, 3)} cargado: faltaron ${missing} y el stock quedó en 0.`;
      shortfalls.push(`${sku} faltaron ${missing}`);
    }
    updates.push({ sku, stock: next.toFixed(3) });
    changes.push({ sku, field: "stock", oldValue: stockText(stock), newValue: stockText(next), note });
  }

  if (updates.length > 0) {
    await tx.$executeRaw`
      UPDATE "ManualProduct" AS m
      SET "stock" = u.stock, "updatedAt" = now(), "updatedBy" = ${WEB_SALE_ACTOR}
      FROM UNNEST(${updates.map((u) => u.sku)}::text[], ${updates.map((u) => u.stock)}::numeric[]) AS u(sku, stock)
      WHERE m."sku" = u.sku`;
  }
  await recordChanges(tx, changes, { source: "venta-web", actor: WEB_SALE_ACTOR, reference: input.orderId });
  return shortfalls;
}

/**
 * Sistema de gestión "a mano" (ERP_MODE=manual): precio y stock los carga el
 * local en /admin/productos, por formulario o CSV, mientras el sistema real no
 * tenga API. Como con cualquier conector, las reservas de los pedidos
 * pendientes viven en StockCache (lib/stock/reservations.ts); acá solo se
 * descuenta lo vendido, una sola vez por pedido.
 */
export class ManualErp implements ErpClient {
  readonly name = "manual";

  constructor(private readonly prisma: PrismaClient | null = defaultDb) {}

  private client(): PrismaClient {
    if (!this.prisma) throw new ErpUnavailableError("Falta configurar DATABASE_URL para el modo manual");
    return this.prisma;
  }

  /** Solo lo que se puede vender: activo y con precio mayor a 0. */
  async getProducts(): Promise<ErpProduct[]> {
    const rows = await this.client().manualProduct.findMany({
      where: { active: true, price: { gt: 0 } },
      orderBy: { sku: "asc" },
    });
    return rows.map(toErpProduct);
  }

  async getStock(sku: string): Promise<number> {
    const row = await this.client().manualProduct.findUnique({ where: { sku } });
    return row && isSellable(row) ? Math.max(0, row.stock.toNumber()) : 0;
  }

  /**
   * Solo comprueba que alcance lo cargado: no aparta nada. La reserva que
   * evita la sobreventa la hace la tienda en StockCache, en la misma
   * transacción que crea el pedido.
   */
  async reserveStock(orderId: string, lines: StockLine[]): Promise<{ reservationId: string }> {
    const merged = mergeLines(lines);
    const rows = await this.client().manualProduct.findMany({ where: { sku: { in: merged.map((l) => l.sku) } } });
    const bySku = new Map(rows.map((r) => [r.sku, r]));
    const missing = merged
      .filter(({ sku, quantity }) => {
        const row = bySku.get(sku);
        return !row || !isSellable(row) || row.stock.lt(quantity);
      })
      .map((l) => l.sku);
    if (missing.length > 0) throw new OutOfStockError(missing);
    return { reservationId: `manual-${orderId}` };
  }

  async releaseReservation(): Promise<void> {
    // Nada que liberar: reserveStock no aparta stock en este sistema.
  }

  /**
   * Descuenta el stock de la venta en una transacción. Es idempotente por
   * pedido: la fila de ManualSale se inserta primero y, si ya existía, no se
   * descuenta de nuevo y se devuelve el mismo saleId.
   */
  async commitSale(input: CommitSaleInput): Promise<{ saleId: string }> {
    const client = this.client();
    const shortfalls = await client.$transaction(async (tx) => {
      const inserted = await tx.$executeRaw`
        INSERT INTO "ManualSale" ("orderId", "createdAt") VALUES (${input.orderId}, now())
        ON CONFLICT ("orderId") DO NOTHING`;
      return inserted === 1 ? decrementStock(tx, input) : [];
    });

    // El aviso para el panel se guarda con la transacción ya cerrada.
    if (shortfalls.length > 0) {
      const order = await client.order
        .findUnique({ where: { id: input.orderId }, select: { number: true } })
        .catch(() => null);
      await logSync({
        direction: "WEB_TO_ERP",
        status: "ERROR",
        operation: "sale-shortfall",
        reference: order ? `pedido ${order.number}` : `pedido ${input.orderId}`,
        itemsCount: shortfalls.length,
        message: `Se vendió más de lo cargado a mano: ${shortfalls.join("; ")}. Revisá el stock real.`,
      });
    }
    return { saleId: `manual-${input.orderId}` };
  }
}
