import "server-only";
import { z } from "zod";
import { requireDb } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { MAX_IMPORT_ROWS, type ImportOp, type ImportSummary } from "./import";
import { MAX_NAME, SKU_PATTERN, UNITS } from "./schemas";
import { applyProductPatches, type PatchResult } from "./store";

// Lotes de importación: la vista previa guarda lo validado y "Aplicar cambios"
// lo aplica una sola vez (UPDATE condicional) y antes de que venza.

export const IMPORT_TTL_MINUTES = 30;

export type BatchErrorCode = "not_found" | "applied" | "expired" | "needs_confirmation";

export class ImportBatchError extends Error {
  constructor(public readonly code: BatchErrorCode) {
    super(`Lote de importación: ${code}`);
    this.name = "ImportBatchError";
  }
}

const decimalText = z.string().regex(/^\d{1,8}(\.\d{1,3})?$/);

// Lo guardado se vuelve a validar antes de escribir en la base.
const payloadSchema = z
  .array(
    z.object({
      row: z.number().int(),
      sku: z.string().regex(SKU_PATTERN),
      isNew: z.boolean(),
      set: z.object({
        name: z.string().min(1).max(MAX_NAME).optional(),
        price: decimalText.optional(),
        listPrice: decimalText.nullable().optional(),
        stock: decimalText.optional(),
        unit: z.enum(UNITS).optional(),
      }),
    }),
  )
  .max(MAX_IMPORT_ROWS);

export interface BatchView {
  id: string;
  createdBy: string;
  createdAt: Date;
  expiresAt: Date;
  appliedAt: Date | null;
  appliedBy: string | null;
  summary: ImportSummary;
}

export async function createImportBatch(input: {
  actor: string;
  fileName: string;
  ops: ImportOp[];
  summary: ImportSummary;
  now?: Date;
}): Promise<string> {
  const db = requireDb();
  const now = input.now ?? new Date();
  // Los lotes sin aplicar que vencieron hace más de un día ya no sirven.
  await db.importBatch.deleteMany({
    where: { appliedAt: null, expiresAt: { lt: new Date(now.getTime() - 24 * 3_600_000) } },
  });
  const batch = await db.importBatch.create({
    data: {
      createdBy: input.actor,
      fileName: input.fileName,
      expiresAt: new Date(now.getTime() + IMPORT_TTL_MINUTES * 60_000),
      payload: input.ops as unknown as Prisma.InputJsonValue,
      summary: input.summary as unknown as Prisma.InputJsonValue,
    },
    select: { id: true },
  });
  return batch.id;
}

export async function getImportBatch(id: string): Promise<BatchView | null> {
  const batch = await requireDb().importBatch.findUnique({
    where: { id },
    select: { id: true, createdBy: true, createdAt: true, expiresAt: true, appliedAt: true, appliedBy: true, summary: true },
  });
  return batch ? { ...batch, summary: batch.summary as unknown as ImportSummary } : null;
}

/**
 * Aplica el lote en una transacción: primero lo marca como aplicado con un
 * UPDATE condicional (sin aplicar y sin vencer), así dos clics o dos pestañas
 * no lo aplican dos veces. Si algo falla, se deshace todo y se puede reintentar.
 */
export async function applyImportBatch(
  id: string,
  options: { actor: string; confirmed: boolean; mirrorStockCache: boolean; now?: Date },
): Promise<PatchResult> {
  const db = requireDb();
  const now = options.now ?? new Date();
  const batch = await db.importBatch.findUnique({ where: { id }, select: { appliedAt: true, expiresAt: true, summary: true } });
  if (!batch) throw new ImportBatchError("not_found");
  if (batch.appliedAt) throw new ImportBatchError("applied");
  if (batch.expiresAt <= now) throw new ImportBatchError("expired");
  const summary = batch.summary as unknown as Pick<ImportSummary, "warningCount">;
  if (summary.warningCount > 0 && !options.confirmed) throw new ImportBatchError("needs_confirmation");

  return db.$transaction(
    async (tx) => {
      const claimed = await tx.importBatch.updateMany({
        where: { id, appliedAt: null, expiresAt: { gt: now } },
        data: { appliedAt: now, appliedBy: options.actor },
      });
      if (claimed.count !== 1) throw new ImportBatchError("applied");
      const { payload } = await tx.importBatch.findUniqueOrThrow({ where: { id }, select: { payload: true } });
      const ops = payloadSchema.parse(payload);
      return applyProductPatches(
        tx,
        ops.map((op) => ({ sku: op.sku, ...op.set })),
        { source: "csv", actor: options.actor, reference: id, mirrorStockCache: options.mirrorStockCache },
      );
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}
