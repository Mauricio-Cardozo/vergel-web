import "server-only";
import { getErp, withTimeout } from "@/lib/erp";
import type { ErpProduct } from "@/lib/erp/types";
import { readStockCache, type CachedStock } from "@/lib/stock/cache";
import { getCategories, getProductContent } from "./content";
import type { CatalogProduct, Category, ProductContent, StockSource, StockStatus } from "./types";

export { getSiteSettings, CONTENT_TAG } from "./content";
export type * from "./types";

const LOW_STOCK = 3;

function statusFor(quantity: number, confirmed: boolean): StockStatus {
  if (!confirmed) return "unconfirmed";
  if (quantity <= 0) return "out";
  return quantity <= LOW_STOCK ? "low" : "available";
}

function merge(content: ProductContent, erp: ErpProduct): CatalogProduct {
  return {
    ...content,
    price: erp.price,
    listPrice: erp.listPrice && erp.listPrice > erp.price ? erp.listPrice : null,
    unit: erp.unit,
    stock: { status: statusFor(erp.stock, true), quantity: erp.stock },
  };
}

function mergeCached(content: ProductContent, cached: CachedStock): CatalogProduct {
  return {
    ...content,
    price: cached.price,
    listPrice: cached.listPrice && cached.listPrice > cached.price ? cached.listPrice : null,
    unit: cached.unit === "kg" ? "kg" : "unidad",
    // Copia vieja: se muestra, pero "a confirmar".
    stock: { status: "unconfirmed", quantity: cached.available },
  };
}

export interface Catalog {
  products: CatalogProduct[];
  categories: Category[];
  stockSource: StockSource;
}

/**
 * Une el contenido de Sanity con precio y stock del sistema de gestión.
 * Si el sistema no responde, usa la última copia guardada. Nunca tira error.
 */
export async function getCatalog(): Promise<Catalog> {
  const [contentResult, categoriesResult, erpResult] = await Promise.allSettled([
    getProductContent(),
    getCategories(),
    withTimeout(getErp().getProducts()),
  ]);

  const content = contentResult.status === "fulfilled" ? contentResult.value : [];
  const categories = categoriesResult.status === "fulfilled" ? categoriesResult.value : [];
  if (contentResult.status === "rejected") {
    console.error("[catalogo] no se pudo leer el contenido:", String(contentResult.reason));
  }

  if (erpResult.status === "fulfilled") {
    const bySku = new Map(erpResult.value.map((p) => [p.sku, p]));
    // Un producto sin precio en el sistema no se puede vender: no se muestra.
    const products = content.flatMap((c) => {
      const erp = bySku.get(c.sku);
      return erp ? [merge(c, erp)] : [];
    });
    return { products, categories, stockSource: "live" };
  }

  console.error("[catalogo] el sistema de gestión no respondió:", String(erpResult.reason));
  const cache = await readStockCache();
  const products = content.flatMap((c) => {
    const cached = cache.get(c.sku);
    return cached ? [mergeCached(c, cached)] : [];
  });
  return { products, categories, stockSource: cache.size > 0 ? "cache" : "none" };
}

export async function getProductBySlug(slug: string): Promise<CatalogProduct | null> {
  const { products } = await getCatalog();
  return products.find((p) => p.slug === slug) ?? null;
}
