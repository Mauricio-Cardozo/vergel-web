import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { recordChanges, type ChangeContext, type ChangeEntry, type ChangeField } from "./history";
import { priceText, stockText } from "./numbers";
import type { Unit } from "./schemas";

// Escritura de precio y stock manual. Todo pasa por applyProductPatches, la
// use el panel (un producto) o una importación (miles): pocas consultas en
// bloque, el historial en la misma transacción y la copia de la web al día.

type Tx = Prisma.TransactionClient;

/** Estado de un producto manual, con los números como texto canónico ("1234.50", "1.5"). */
export interface ManualState {
  sku: string;
  name: string;
  price: string;
  listPrice: string | null;
  stock: string;
  unit: string;
  active: boolean;
}

/** Lo que cambia de un producto. Lo que no viene queda como está. */
export interface ProductPatch {
  sku: string;
  name?: string;
  price?: string;
  listPrice?: string | null;
  stock?: string;
  unit?: Unit;
  active?: boolean;
}

export interface PatchOptions extends ChangeContext {
  /** Copia el resultado a StockCache para que la web lo muestre enseguida (ERP_MODE=manual). */
  mirrorStockCache: boolean;
}

export interface PatchResult {
  created: number;
  updated: number;
  unchanged: number;
  /** Filas escritas en el historial. */
  changes: number;
}

export class InvalidPatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidPatchError";
  }
}

const bySkuOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const isSellable = (s: Pick<ManualState, "active" | "price">) => s.active && Number(s.price) > 0;

/** Lee y bloquea (FOR UPDATE, en orden de SKU) los productos manuales pedidos. */
export async function lockManualProducts(tx: Tx, skus: string[]): Promise<Map<string, ManualState>> {
  if (skus.length === 0) return new Map();
  const rows = await tx.$queryRaw<
    {
      sku: string;
      name: string;
      price: Prisma.Decimal;
      listPrice: Prisma.Decimal | null;
      stock: Prisma.Decimal;
      unit: string;
      active: boolean;
    }[]
  >`
    SELECT "sku", "name", "price", "listPrice", "stock", "unit", "active"
    FROM "ManualProduct"
    WHERE "sku" = ANY(${skus}::text[])
    ORDER BY "sku"
    FOR UPDATE`;
  return new Map(
    rows.map((r) => [
      r.sku,
      {
        sku: r.sku,
        name: r.name,
        price: priceText(r.price),
        listPrice: r.listPrice === null ? null : priceText(r.listPrice),
        stock: stockText(r.stock),
        unit: r.unit,
        active: r.active,
      },
    ]),
  );
}

const NUMERIC: ChangeField[] = ["price", "listPrice", "stock"];
const FIELDS: ChangeField[] = ["price", "listPrice", "stock", "active", "name", "unit"];

function fieldText(state: ManualState, field: ChangeField): string | null {
  return field === "active" ? String(state.active) : state[field];
}

function sameValue(field: ChangeField, a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return NUMERIC.includes(field) ? Number(a) === Number(b) : a === b;
}

/** Qué anotar en el historial. Un alta anota precio, stock, oferta y si nace inactivo. */
function diff(before: ManualState | null, after: ManualState): ChangeEntry[] {
  if (!before) {
    const entries: ChangeEntry[] = [
      { sku: after.sku, field: "price", oldValue: null, newValue: after.price, note: "Alta del producto" },
      { sku: after.sku, field: "stock", oldValue: null, newValue: after.stock },
    ];
    if (after.listPrice !== null) entries.push({ sku: after.sku, field: "listPrice", oldValue: null, newValue: after.listPrice });
    if (!after.active) entries.push({ sku: after.sku, field: "active", oldValue: null, newValue: "false" });
    return entries;
  }
  return FIELDS.flatMap((field) => {
    const oldValue = fieldText(before, field);
    const newValue = fieldText(after, field);
    return sameValue(field, oldValue, newValue) ? [] : [{ sku: after.sku, field, oldValue, newValue }];
  });
}

async function upsertManualProducts(tx: Tx, rows: ManualState[], actor: string): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "ManualProduct" ("sku", "name", "price", "listPrice", "stock", "unit", "active", "updatedAt", "updatedBy")
    SELECT u.sku, u.name, u.price, u.list_price, u.stock, u.unit, u.active, now(), ${actor}
    FROM UNNEST(
      ${rows.map((r) => r.sku)}::text[],
      ${rows.map((r) => r.name)}::text[],
      ${rows.map((r) => r.price)}::numeric[],
      ${rows.map((r) => r.listPrice)}::numeric[],
      ${rows.map((r) => r.stock)}::numeric[],
      ${rows.map((r) => r.unit)}::text[],
      ${rows.map((r) => r.active)}::boolean[]
    ) AS u(sku, name, price, list_price, stock, unit, active)
    ON CONFLICT ("sku") DO UPDATE SET
      "name" = EXCLUDED."name",
      "price" = EXCLUDED."price",
      "listPrice" = EXCLUDED."listPrice",
      "stock" = EXCLUDED."stock",
      "unit" = EXCLUDED."unit",
      "active" = EXCLUDED."active",
      "updatedAt" = EXCLUDED."updatedAt",
      "updatedBy" = EXCLUDED."updatedBy"`;
}

/**
 * Pasa el estado manual a StockCache, la copia que lee el checkout, sin tocar
 * `reserved` (lo apartado por pedidos pendientes). Lo que no se vende
 * (inactivo o con precio 0) queda con stock 0 en la copia: nadie lo puede reservar.
 */
export async function mirrorToStockCache(tx: Tx, states: ManualState[]): Promise<void> {
  if (states.length === 0) return;
  const sorted = [...states].sort((a, b) => bySkuOrder(a.sku, b.sku));
  // Se bloquea en orden de SKU, como las reservas del checkout, para no cruzarse.
  await tx.$queryRaw`
    SELECT "sku" FROM "StockCache" WHERE "sku" = ANY(${sorted.map((s) => s.sku)}::text[]) ORDER BY "sku" FOR UPDATE`;

  const sellable = sorted.filter(isSellable);
  const blocked = sorted.filter((s) => !isSellable(s)).map((s) => s.sku);
  if (sellable.length > 0) {
    await tx.$executeRaw`
      INSERT INTO "StockCache" ("sku", "name", "price", "listPrice", "stock", "unit", "syncedAt", "updatedAt")
      SELECT u.sku, u.name, u.price, u.list_price, u.stock, u.unit, now(), now()
      FROM UNNEST(
        ${sellable.map((s) => s.sku)}::text[],
        ${sellable.map((s) => s.name)}::text[],
        ${sellable.map((s) => s.price)}::numeric[],
        ${sellable.map((s) => s.listPrice)}::numeric[],
        ${sellable.map((s) => s.stock)}::numeric[],
        ${sellable.map((s) => s.unit)}::text[]
      ) AS u(sku, name, price, list_price, stock, unit)
      ON CONFLICT ("sku") DO UPDATE SET
        "name" = EXCLUDED."name",
        "price" = EXCLUDED."price",
        "listPrice" = EXCLUDED."listPrice",
        "stock" = EXCLUDED."stock",
        "unit" = EXCLUDED."unit",
        "syncedAt" = EXCLUDED."syncedAt",
        "updatedAt" = EXCLUDED."updatedAt"`;
  }
  if (blocked.length > 0) {
    await tx.$executeRaw`
      UPDATE "StockCache" SET "stock" = 0, "syncedAt" = now(), "updatedAt" = now()
      WHERE "sku" = ANY(${blocked}::text[])`;
  }
}

/**
 * Aplica cambios de precio y stock dentro de una transacción: bloquea los
 * productos, escribe solo lo que cambió, anota cada cambio en el historial y
 * (si corresponde) actualiza la copia de la web. Un producto nuevo necesita
 * nombre y precio; el stock arranca en 0 si no viene.
 */
export async function applyProductPatches(tx: Tx, patches: ProductPatch[], options: PatchOptions): Promise<PatchResult> {
  const merged = new Map<string, ProductPatch>();
  for (const patch of patches) merged.set(patch.sku, { ...merged.get(patch.sku), ...patch });
  const skus = [...merged.keys()].sort(bySkuOrder);
  const current = await lockManualProducts(tx, skus);

  const result: PatchResult = { created: 0, updated: 0, unchanged: 0, changes: 0 };
  const states: ManualState[] = [];
  const writes: ManualState[] = [];
  const changes: ChangeEntry[] = [];

  for (const sku of skus) {
    const patch = merged.get(sku)!;
    const before = current.get(sku) ?? null;
    const name = patch.name ?? before?.name;
    const price = patch.price ?? before?.price;
    if (name === undefined || price === undefined) {
      throw new InvalidPatchError(`Falta el nombre o el precio del producto nuevo ${sku}`);
    }
    const listPrice = patch.listPrice !== undefined ? patch.listPrice : (before?.listPrice ?? null);
    const after: ManualState = {
      sku,
      name,
      price: priceText(price),
      listPrice: listPrice ? priceText(listPrice) : null,
      stock: stockText(patch.stock ?? before?.stock ?? "0"),
      unit: patch.unit ?? before?.unit ?? "unidad",
      active: patch.active ?? before?.active ?? true,
    };
    states.push(after);
    const entries = diff(before, after);
    if (before && entries.length === 0) {
      result.unchanged++;
      continue;
    }
    if (before) result.updated++;
    else result.created++;
    writes.push(after);
    changes.push(...entries);
  }

  if (writes.length > 0) await upsertManualProducts(tx, writes, options.actor);
  result.changes = await recordChanges(tx, changes, options);
  if (options.mirrorStockCache) await mirrorToStockCache(tx, states);
  return result;
}
