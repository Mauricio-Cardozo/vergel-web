import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";

type Tx = Prisma.TransactionClient;
interface Line {
  sku: string;
  quantity: number | Prisma.Decimal;
}

// Las reservas viven en Postgres: el UPDATE condicional bloquea la fila y
// vuelve a evaluar el WHERE, así dos compras simultáneas no pueden llevarse
// la misma unidad. Se ordena por SKU para no generar bloqueos cruzados.
const bySku = <T extends Line>(lines: T[]) => [...lines].sort((a, b) => a.sku.localeCompare(b.sku));
const qty = (l: Line) => (typeof l.quantity === "number" ? l.quantity : l.quantity.toNumber());

/** Aparta stock. Devuelve los SKU que no alcanzaron (y en ese caso hay que deshacer la transacción). */
export async function reserveStock(tx: Tx, lines: Line[]): Promise<string[]> {
  const missing: string[] = [];
  for (const line of bySku(lines)) {
    const updated = await tx.$executeRaw`
      UPDATE "StockCache"
      SET "reserved" = "reserved" + ${qty(line)}, "updatedAt" = now()
      WHERE "sku" = ${line.sku} AND "stock" - "reserved" >= ${qty(line)}`;
    if (updated !== 1) missing.push(line.sku);
  }
  return missing;
}

/** Aparta stock aunque no alcance (pago que llegó tarde): la plata ya entró. */
export async function forceReserveStock(tx: Tx, lines: Line[]): Promise<void> {
  for (const line of bySku(lines)) {
    await tx.$executeRaw`
      UPDATE "StockCache" SET "reserved" = "reserved" + ${qty(line)}, "updatedAt" = now()
      WHERE "sku" = ${line.sku}`;
  }
}

/** Devuelve el stock apartado (pedido vencido o cancelado). */
export async function releaseStock(tx: Tx, lines: Line[]): Promise<void> {
  for (const line of bySku(lines)) {
    await tx.$executeRaw`
      UPDATE "StockCache" SET "reserved" = GREATEST("reserved" - ${qty(line)}, 0), "updatedAt" = now()
      WHERE "sku" = ${line.sku}`;
  }
}

/** La venta quedó registrada en el sistema: lo apartado pasa a descontarse del stock. */
export async function consumeStock(tx: Tx, lines: Line[]): Promise<void> {
  for (const line of bySku(lines)) {
    await tx.$executeRaw`
      UPDATE "StockCache"
      SET "stock" = GREATEST("stock" - ${qty(line)}, 0),
          "reserved" = GREATEST("reserved" - ${qty(line)}, 0),
          "updatedAt" = now()
      WHERE "sku" = ${line.sku}`;
  }
}
