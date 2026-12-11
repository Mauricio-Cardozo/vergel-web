// Cálculo de totales en centavos enteros para no arrastrar errores de coma flotante.
// Lo usa el servidor para cobrar y el navegador solo para mostrar.

export interface TotalsInput {
  lines: { unitPrice: number; quantity: number }[];
  deliveryMethod: "PICKUP" | "DELIVERY";
  shippingCost: number | null;
  freeShippingThreshold: number | null;
}

export interface Totals {
  subtotal: number;
  shippingCost: number;
  total: number;
  /** false si es envío y el local todavía no cargó el costo: no se puede cobrar online. */
  shippingAvailable: boolean;
}

export const toCents = (pesos: number) => Math.round(pesos * 100);
const toPesos = (cents: number) => cents / 100;

export function computeTotals(input: TotalsInput): Totals {
  const subtotal = input.lines.reduce((sum, l) => sum + toCents(l.unitPrice) * l.quantity, 0);
  let shipping = 0;
  let shippingAvailable = true;

  if (input.deliveryMethod === "DELIVERY") {
    const free = input.freeShippingThreshold !== null && subtotal >= toCents(input.freeShippingThreshold);
    if (!free) {
      if (input.shippingCost === null) shippingAvailable = false;
      else shipping = toCents(input.shippingCost);
    }
  }

  return {
    subtotal: toPesos(subtotal),
    shippingCost: toPesos(shipping),
    total: toPesos(subtotal + shipping),
    shippingAvailable,
  };
}
