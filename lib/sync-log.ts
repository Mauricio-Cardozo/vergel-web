import "server-only";
import { db } from "@/lib/db";
import type { SyncDirection, SyncStatus } from "@/lib/generated/prisma/enums";

interface Entry {
  direction: SyncDirection;
  status: SyncStatus;
  operation: string;
  reference?: string | null;
  itemsCount?: number | null;
  /** Mensaje técnico sin datos personales. */
  message?: string | null;
  durationMs?: number | null;
}

/** Registra una sincronización. Si la base falla, lo deja en el log del servidor. */
export async function logSync(entry: Entry): Promise<void> {
  const message = entry.message?.slice(0, 500) ?? null;
  if (!db) {
    console.info("[sync]", entry.operation, entry.status, message ?? "");
    return;
  }
  try {
    await db.syncLog.create({ data: { ...entry, message } });
  } catch (error) {
    console.error("[sync] no se pudo guardar el log:", error instanceof Error ? error.message : "error");
  }
}
