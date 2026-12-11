import { describe, expect, it } from "vitest";
import { cartSchema } from "@/lib/cart/schema";
import { customerSchema } from "@/lib/checkout/schema";

describe("carrito", () => {
  it("acepta SKU y cantidad válidos", () => {
    expect(cartSchema.safeParse([{ sku: "VG-001", quantity: 2 }]).success).toBe(true);
  });

  it.each([
    [{ sku: "VG-001", quantity: 0 }],
    [{ sku: "VG-001", quantity: -1 }],
    [{ sku: "VG-001", quantity: 1.5 }],
    [{ sku: "VG-001", quantity: 100 }],
    [{ sku: "<script>", quantity: 1 }],
  ])("rechaza %o", (line) => {
    expect(cartSchema.safeParse([line]).success).toBe(false);
  });

  it("ignora precios que mande el navegador", () => {
    const parsed = cartSchema.parse([{ sku: "VG-001", quantity: 1, price: 1 }]);
    expect(parsed[0]).toEqual({ sku: "VG-001", quantity: 1 });
  });
});

describe("datos del cliente", () => {
  const base = { fullName: "Ana Pérez", phone: "379 401-0000", deliveryMethod: "PICKUP" as const };

  it("limpia el teléfono", () => {
    expect(customerSchema.parse(base).phone).toBe("3794010000");
  });

  it("pide dirección si es envío", () => {
    const result = customerSchema.safeParse({ ...base, deliveryMethod: "DELIVERY" });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path[0]);
    expect(paths).toContain("street");
    expect(paths).toContain("streetNumber");
  });

  it("rechaza un teléfono con letras", () => {
    expect(customerSchema.safeParse({ ...base, phone: "llamame" }).success).toBe(false);
  });
});

describe("pedido para pagar", async () => {
  const { checkoutRequestSchema } = await import("@/lib/checkout/request");
  const customer = { fullName: "Ana Pérez", phone: "3794010000", deliveryMethod: "PICKUP" };

  it("rechaza un carrito vacío", () => {
    expect(checkoutRequestSchema.safeParse({ lines: [], customer }).success).toBe(false);
  });

  it("no acepta totales ni precios del navegador", () => {
    const parsed = checkoutRequestSchema.parse({ lines: [{ sku: "VG-001", quantity: 1 }], customer, total: 1 });
    expect(parsed).not.toHaveProperty("total");
  });
});
