import { describe, expect, it } from "vitest";
import { computeTotals } from "@/lib/checkout/totals";

const base = { shippingCost: 1500, freeShippingThreshold: 15000 };

describe("totales", () => {
  it("retiro en el local: sin envío", () => {
    const t = computeTotals({ ...base, deliveryMethod: "PICKUP", lines: [{ unitPrice: 2200, quantity: 2 }] });
    expect(t).toEqual({ subtotal: 4400, shippingCost: 0, total: 4400, shippingAvailable: true });
  });

  it("envío debajo del mínimo: se cobra", () => {
    const t = computeTotals({ ...base, deliveryMethod: "DELIVERY", lines: [{ unitPrice: 2200, quantity: 2 }] });
    expect(t.shippingCost).toBe(1500);
    expect(t.total).toBe(5900);
  });

  it("envío desde el mínimo: gratis", () => {
    const t = computeTotals({ ...base, deliveryMethod: "DELIVERY", lines: [{ unitPrice: 7500, quantity: 2 }] });
    expect(t.shippingCost).toBe(0);
    expect(t.total).toBe(15000);
  });

  it("sin costo de envío cargado: no se puede cobrar online", () => {
    const t = computeTotals({ shippingCost: null, freeShippingThreshold: null, deliveryMethod: "DELIVERY", lines: [{ unitPrice: 100, quantity: 1 }] });
    expect(t.shippingAvailable).toBe(false);
  });

  it("no arrastra errores de coma flotante", () => {
    const t = computeTotals({ ...base, deliveryMethod: "PICKUP", lines: [{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }] });
    expect(t.total).toBe(0.3);
  });
});
