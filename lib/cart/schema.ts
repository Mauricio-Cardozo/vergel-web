import { z } from "zod";

// Lo único que guarda el navegador: SKU y cantidad. Nunca precios.
export const MAX_QUANTITY = 99;
export const MAX_LINES = 50;

export const cartLineSchema = z.object({
  sku: z.string().regex(/^[A-Za-z0-9._-]{1,40}$/),
  quantity: z.number().int().min(1).max(MAX_QUANTITY),
});

export const cartSchema = z.array(cartLineSchema).max(MAX_LINES);

export type CartLine = z.infer<typeof cartLineSchema>;

export interface QuotedLine {
  sku: string;
  slug: string;
  name: string;
  presentation: string | null;
  image: { url: string; alt: string } | null;
  unitPrice: number;
  /** Cantidad pedida, recortada al stock disponible. */
  quantity: number;
  requestedQuantity: number;
  maxQuantity: number;
  lineTotal: number;
  confirmed: boolean;
}

export interface CartQuote {
  lines: QuotedLine[];
  /** SKU que ya no existen o no tienen precio. */
  unavailable: string[];
  subtotal: number;
  freeShippingThreshold: number | null;
  shippingCost: number | null;
  /** false si algún precio o stock salió de la copia guardada. */
  confirmed: boolean;
}
