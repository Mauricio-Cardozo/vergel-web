import "server-only";
import { getProductContent } from "@/lib/catalog/content";
import type { ProductContent } from "@/lib/catalog/types";
import { requireDb } from "@/lib/db";
import type { ManualProduct, ProductChange } from "@/lib/generated/prisma/client";
import type { ProductFlag } from "./format";
import { priceText, stockText } from "./numbers";
import type { ProductFilter } from "./schemas";

// Datos de /admin/productos: une las fichas de Sanity (nombre y slug) con lo
// cargado a mano y lo reservado por pedidos pendientes (StockCache).

export interface ManualView {
  name: string;
  /** Texto canónico: "1234.50". */
  price: string;
  listPrice: string | null;
  /** Texto canónico: "12" o "1.5". */
  stock: string;
  unit: string;
  active: boolean;
  updatedAt: Date;
  updatedBy: string;
}

export interface AdminProduct {
  sku: string;
  /** Nombre de la ficha de Sanity o, si no hay, el cargado a mano. */
  name: string;
  slug: string | null;
  manual: ManualView | null;
  reserved: number;
  /** Stock menos lo reservado; null si no hay carga manual. */
  available: number | null;
  flags: ProductFlag[];
}

async function readSanity(): Promise<{ products: ProductContent[]; ok: boolean }> {
  try {
    return { products: await getProductContent(), ok: true };
  } catch (error) {
    console.error("[productos] no se pudo leer Sanity:", error instanceof Error ? error.message : "error");
    return { products: [], ok: false };
  }
}

function toView(p: ManualProduct): ManualView {
  return {
    name: p.name,
    price: priceText(p.price),
    listPrice: p.listPrice === null ? null : priceText(p.listPrice),
    stock: stockText(p.stock),
    unit: p.unit,
    active: p.active,
    updatedAt: p.updatedAt,
    updatedBy: p.updatedBy,
  };
}

function build(sku: string, content: ProductContent | undefined, manual: ManualView | null, reserved: number, sanityOk: boolean): AdminProduct {
  const flags: ProductFlag[] = [];
  if (!manual) {
    if (content) flags.push("sin-precio");
  } else {
    if (Number(manual.price) <= 0) flags.push("precio-cero");
    if (!manual.active) flags.push("inactivo");
    if (sanityOk && !content) flags.push("sin-ficha");
  }
  return {
    sku,
    name: content?.name ?? manual?.name ?? sku,
    slug: content?.slug ?? null,
    manual,
    reserved,
    available: manual ? Math.max(0, Number(manual.stock) - reserved) : null,
    flags,
  };
}

const byName = (a: AdminProduct, b: AdminProduct) =>
  a.name.localeCompare(b.name, "es", { sensitivity: "base" }) || (a.sku < b.sku ? -1 : 1);

/** Todos los productos de Sanity y todos los cargados a mano, ordenados por nombre. */
export async function listAdminProducts(): Promise<{ products: AdminProduct[]; sanityOk: boolean }> {
  const db = requireDb();
  const [sanity, manual, cache] = await Promise.all([
    readSanity(),
    db.manualProduct.findMany(),
    db.stockCache.findMany({ select: { sku: true, reserved: true } }),
  ]);
  const content = new Map(sanity.products.map((p) => [p.sku, p]));
  const manualBySku = new Map(manual.map((p) => [p.sku, toView(p)]));
  const reserved = new Map(cache.map((c) => [c.sku, c.reserved.toNumber()]));
  const skus = new Set([...content.keys(), ...manualBySku.keys()]);
  const products = [...skus].map((sku) =>
    build(sku, content.get(sku), manualBySku.get(sku) ?? null, reserved.get(sku) ?? 0, sanity.ok),
  );
  return { products: products.sort(byName), sanityOk: sanity.ok };
}

const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filterAdminProducts(
  products: AdminProduct[],
  { q, filtro }: { q?: string; filtro?: ProductFilter },
): AdminProduct[] {
  const needle = q ? normalize(q) : null;
  return products.filter((p) => {
    if (needle && ![p.sku, p.name, p.manual?.name ?? ""].some((text) => normalize(text).includes(needle))) return false;
    switch (filtro) {
      case "sin-precio":
        return p.flags.includes("sin-precio") || p.flags.includes("precio-cero");
      case "sin-ficha":
        return p.flags.includes("sin-ficha");
      case "inactivos":
        return p.flags.includes("inactivo");
      case "reservados":
        return p.reserved > 0;
      default:
        return true;
    }
  });
}

/** Un producto con sus últimos cambios. null si el SKU no está ni en Sanity ni cargado a mano. */
export async function getAdminProduct(
  sku: string,
  historyLimit = 100,
): Promise<{ product: AdminProduct; history: ProductChange[] } | null> {
  const db = requireDb();
  const [sanity, manual, cache, history] = await Promise.all([
    readSanity(),
    db.manualProduct.findUnique({ where: { sku } }),
    db.stockCache.findUnique({ where: { sku }, select: { reserved: true } }),
    db.productChange.findMany({
      where: { sku },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: historyLimit,
    }),
  ]);
  const content = sanity.products.find((p) => p.sku === sku);
  if (!content && !manual && history.length === 0) return null;
  const product = build(sku, content, manual ? toView(manual) : null, cache?.reserved.toNumber() ?? 0, sanity.ok);
  return { product, history };
}
