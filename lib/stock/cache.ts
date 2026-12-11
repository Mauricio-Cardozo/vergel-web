import "server-only";
import { db } from "@/lib/db";
import type { ErpProduct } from "@/lib/erp/types";

export interface CachedStock {
  sku: string;
  name: string;
  price: number;
  listPrice: number | null;
  /** Stock vendible: lo que hay menos lo reservado por pedidos web. */
  available: number;
  unit: string;
  syncedAt: Date;
}

/** Lee la última copia del stock. Nunca tira error: si falla, devuelve vacío. */
export async function readStockCache(): Promise<Map<string, CachedStock>> {
  if (!db) return new Map();
  try {
    const rows = await db.stockCache.findMany();
    return new Map(
      rows.map((r) => [
        r.sku,
        {
          sku: r.sku,
          name: r.name,
          price: r.price.toNumber(),
          listPrice: r.listPrice?.toNumber() ?? null,
          available: Math.max(0, r.stock.minus(r.reserved).toNumber()),
          unit: r.unit,
          syncedAt: r.syncedAt,
        },
      ]),
    );
  } catch (error) {
    console.error("[stock] no se pudo leer la caché:", error instanceof Error ? error.message : "error");
    return new Map();
  }
}

/**
 * Guarda lo que informó el sistema de gestión. El stock del sistema ya
 * descuenta lo vendido; `reserved` (pedidos web pendientes) no se toca.
 */
export async function writeStockCache(products: ErpProduct[]): Promise<number> {
  if (!db || products.length === 0) return 0;
  const syncedAt = new Date();
  await db.$transaction(
    products.map((p) =>
      db!.stockCache.upsert({
        where: { sku: p.sku },
        create: {
          sku: p.sku,
          name: p.name,
          price: p.price,
          listPrice: p.listPrice,
          stock: p.stock,
          unit: p.unit,
          syncedAt,
        },
        update: { name: p.name, price: p.price, listPrice: p.listPrice, stock: p.stock, unit: p.unit, syncedAt },
      }),
    ),
  );
  return products.length;
}
