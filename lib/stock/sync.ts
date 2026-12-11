import "server-only";
import { revalidatePath } from "next/cache";
import { getErp, withTimeout } from "@/lib/erp";
import { logSync } from "@/lib/sync-log";
import { writeStockCache } from "./cache";

export interface SyncResult {
  ok: boolean;
  items: number;
  durationMs: number;
}

/** Trae precio y stock del sistema de gestión y actualiza la copia de la web. */
export async function syncStockFromErp(): Promise<SyncResult> {
  const started = Date.now();
  const erp = getErp();
  try {
    const products = await withTimeout(erp.getProducts(), 15_000);
    const items = await writeStockCache(products);
    const durationMs = Date.now() - started;
    await logSync({
      direction: "ERP_TO_WEB",
      status: "OK",
      operation: "sync-stock",
      reference: erp.name,
      itemsCount: items,
      durationMs,
    });
    // El catálogo y las fichas se regeneran en la próxima visita.
    revalidatePath("/");
    revalidatePath("/producto/[slug]", "page");
    return { ok: true, items, durationMs };
  } catch (error) {
    const durationMs = Date.now() - started;
    await logSync({
      direction: "ERP_TO_WEB",
      status: "ERROR",
      operation: "sync-stock",
      reference: erp.name,
      message: error instanceof Error ? error.message : "error desconocido",
      durationMs,
    });
    return { ok: false, items: 0, durationMs };
  }
}
