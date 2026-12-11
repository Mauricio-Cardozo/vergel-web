import "server-only";
import { getCatalog, getSiteSettings } from "@/lib/catalog";
import { MAX_QUANTITY, type CartLine, type CartQuote, type QuotedLine } from "./schema";

/** Recalcula precios y stock en el servidor. Los totales del navegador no se usan nunca. */
export async function quoteCart(lines: CartLine[]): Promise<CartQuote> {
  const [{ products }, settings] = await Promise.all([getCatalog(), getSiteSettings()]);
  const bySku = new Map(products.map((p) => [p.sku, p]));

  // Si el mismo SKU viene dos veces, se suman.
  const merged = new Map<string, number>();
  for (const line of lines) merged.set(line.sku, (merged.get(line.sku) ?? 0) + line.quantity);

  const quoted: QuotedLine[] = [];
  const unavailable: string[] = [];

  for (const [sku, requested] of merged) {
    const product = bySku.get(sku);
    if (!product || product.price === null) {
      unavailable.push(sku);
      continue;
    }
    const confirmed = product.stock.status !== "unconfirmed";
    const available = Math.max(0, Math.floor(product.stock.quantity ?? 0));
    const maxQuantity = Math.min(MAX_QUANTITY, available);
    if (maxQuantity === 0) {
      unavailable.push(sku);
      continue;
    }
    const quantity = Math.min(requested, maxQuantity);
    quoted.push({
      sku,
      slug: product.slug,
      name: product.name,
      presentation: product.presentation,
      image: product.image,
      unitPrice: product.price,
      quantity,
      requestedQuantity: requested,
      maxQuantity,
      lineTotal: Math.round(product.price * quantity * 100) / 100,
      confirmed,
    });
  }

  const subtotal = Math.round(quoted.reduce((sum, l) => sum + l.lineTotal, 0) * 100) / 100;

  return {
    lines: quoted,
    unavailable,
    subtotal,
    freeShippingThreshold: settings.freeShippingThreshold,
    shippingCost: settings.shippingCost,
    confirmed: quoted.every((l) => l.confirmed),
  };
}
