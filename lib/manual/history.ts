import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";

/** De dónde vino el cambio: el panel, una importación de CSV o una venta de la tienda. */
export type ChangeSource = "panel" | "csv" | "venta-web";

export type ChangeField = "price" | "listPrice" | "stock" | "active" | "name" | "unit";

export interface ChangeEntry {
  sku: string;
  field: ChangeField;
  oldValue: string | null;
  newValue: string | null;
  note?: string | null;
}

export interface ChangeContext {
  source: ChangeSource;
  actor: string;
  /** Pedido (venta-web) o lote de importación (csv). */
  reference?: string | null;
}

// Tanda de filas por INSERT, lejos del límite de parámetros de Postgres.
const CHUNK = 1000;

/** Guarda los cambios en el historial. Se llama dentro de la transacción del cambio. */
export async function recordChanges(
  tx: Prisma.TransactionClient,
  entries: ChangeEntry[],
  context: ChangeContext,
): Promise<number> {
  for (let i = 0; i < entries.length; i += CHUNK) {
    await tx.productChange.createMany({
      data: entries.slice(i, i + CHUNK).map((e) => ({
        sku: e.sku,
        field: e.field,
        oldValue: e.oldValue,
        newValue: e.newValue,
        note: e.note ?? null,
        source: context.source,
        actor: context.actor,
        reference: context.reference ?? null,
      })),
    });
  }
  return entries.length;
}
