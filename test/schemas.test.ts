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

describe("zona de envíos", async () => {
  const { customerSchemaFor } = await import("@/lib/checkout/schema");
  const { cleanNeighborhoods, findNeighborhood } = await import("@/lib/checkout/delivery-area");
  const sinLista = { name: "Corrientes Capital", neighborhoods: [] };
  const conLista = { name: "Corrientes Capital", neighborhoods: ["Centro", "Camba Cuá"] };
  const envio = {
    fullName: "Ana Pérez",
    phone: "3794010000",
    deliveryMethod: "DELIVERY" as const,
    street: "Junín",
    streetNumber: "1234",
    confirmDeliveryArea: true,
  };
  const paths = (result: { error?: { issues: { path: PropertyKey[] }[] } }) =>
    result.error?.issues.map((i) => i.path[0]) ?? [];

  it("acepta un envío confirmado sin lista de barrios", () => {
    expect(customerSchemaFor(sinLista).safeParse(envio).success).toBe(true);
  });

  it.each([[{ confirmDeliveryArea: undefined }], [{ confirmDeliveryArea: false }]])(
    "rechaza un envío sin confirmar la zona (%o)",
    (cambio) => {
      const result = customerSchemaFor(sinLista).safeParse({ ...envio, ...cambio });
      expect(result.success).toBe(false);
      expect(paths(result)).toEqual(["confirmDeliveryArea"]);
    },
  );

  it("no acepta otra cosa que true como confirmación", () => {
    expect(customerSchema.safeParse({ ...envio, confirmDeliveryArea: "true" }).success).toBe(false);
  });

  it("pide el barrio si el local cargó una lista", () => {
    const result = customerSchemaFor(conLista).safeParse(envio);
    expect(paths(result)).toEqual(["deliveryNeighborhood"]);
  });

  it("rechaza un barrio que no está en la lista", () => {
    const result = customerSchemaFor(conLista).safeParse({ ...envio, deliveryNeighborhood: "Barrio inventado" });
    expect(result.success).toBe(false);
    expect(paths(result)).toEqual(["deliveryNeighborhood"]);
  });

  it("acepta un barrio de la lista aunque cambien tildes o mayúsculas", () => {
    expect(customerSchemaFor(conLista).safeParse({ ...envio, deliveryNeighborhood: "camba  cua" }).success).toBe(true);
    expect(findNeighborhood(conLista.neighborhoods, " CAMBA CUÁ ")).toBe("Camba Cuá");
  });

  it("el retiro en el local no pide zona, barrio ni dirección", () => {
    const retiro = { fullName: "Ana Pérez", phone: "3794010000", deliveryMethod: "PICKUP" as const };
    expect(customerSchemaFor(conLista).safeParse(retiro).success).toBe(true);
    expect(customerSchemaFor(conLista).safeParse({ ...retiro, deliveryNeighborhood: "Barrio inventado" }).success).toBe(true);
  });

  it("limpia la lista de barrios que viene de Sanity", () => {
    expect(cleanNeighborhoods(["Centro", " centro ", "", 3, null, "Camba  Cuá", "x".repeat(61)])).toEqual([
      "Centro",
      "Camba Cuá",
    ]);
  });
});

describe("configuración del sitio", async () => {
  const { siteSettingsSchema } = await import("@/lib/catalog/schemas");

  it("usa la zona de envíos cargada", () => {
    expect(siteSettingsSchema.parse({ deliveryArea: "Corrientes Capital" }).deliveryArea).toBe("Corrientes Capital");
  });

  it("si falta la zona, usa el campo viejo y si no, Corrientes Capital", () => {
    expect(siteSettingsSchema.parse({ shippingZone: "Centro de Corrientes" }).deliveryArea).toBe("Centro de Corrientes");
    expect(siteSettingsSchema.parse({}).deliveryArea).toBe("Corrientes Capital");
  });

  it("una lista de barrios rota no tira abajo la configuración", () => {
    const parsed = siteSettingsSchema.parse({ businessName: "Vergel", deliveryNeighborhoods: "Centro" });
    expect(parsed.businessName).toBe("Vergel");
    expect(parsed.deliveryNeighborhoods).toEqual([]);
  });
});
