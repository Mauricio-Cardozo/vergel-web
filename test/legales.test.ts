import { describe, expect, it } from "vitest";
import { siteSettingsSchema } from "@/lib/catalog/schemas";
import { formatCuit, isValidCuit } from "@/lib/legal/cuit";

describe("CUIT", () => {
  it.each(["20-11111111-2", "20111111112", "33-69345023-9", "30 70308853 4"])("acepta %s", (cuit) => {
    expect(isValidCuit(cuit)).toBe(true);
  });

  it.each(["20-11111111-3", "2011111111", "20-1111111a-2", "", "33-69345023-9-1"])("rechaza %o", (cuit) => {
    expect(isValidCuit(cuit)).toBe(false);
  });

  it("lo muestra siempre con guiones", () => {
    expect(formatCuit("20111111112")).toBe("20-11111111-2");
    expect(formatCuit("20-11111111-3")).toBeNull();
  });
});

describe("datos del vendedor", () => {
  it("toma los datos cargados en Sanity", () => {
    const parsed = siteSettingsSchema.parse({
      legalName: " Almacén de Prueba SRL ",
      cuit: "20111111112",
      taxCondition: "Responsable inscripto",
      legalAddress: "Calle Falsa 123, Corrientes",
    });
    expect(parsed).toMatchObject({
      legalName: "Almacén de Prueba SRL",
      cuit: "20-11111111-2",
      taxCondition: "Responsable inscripto",
      legalAddress: "Calle Falsa 123, Corrientes",
    });
  });

  it("lo vacío o inválido queda como dato a completar, sin romper el resto", () => {
    const parsed = siteSettingsSchema.parse({ businessName: "Vergel", legalName: "  ", cuit: "123", legalAddress: 42 });
    expect(parsed.businessName).toBe("Vergel");
    expect(parsed.legalName).toBeNull();
    expect(parsed.cuit).toBeNull();
    expect(parsed.taxCondition).toBeNull();
    expect(parsed.legalAddress).toBeNull();
  });
});
