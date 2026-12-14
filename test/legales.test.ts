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

describe("pedido de arrepentimiento", async () => {
  const { revocationRequestSchema } = await import("@/lib/revocation/schema");
  const base = { name: "Ana Pérez", contact: "379 401-0000" };

  it("acepta un pedido mínimo, sin número de pedido ni comentario", () => {
    expect(revocationRequestSchema.parse(base)).toEqual({ name: "Ana Pérez", contact: "3794010000" });
  });

  it.each([["125"], ["#125"], ["N.º 125"], ["Nº125"], ["Pedido N.º 125"], ["nro. 125"], [125]])(
    "entiende el número de pedido %o",
    (orderNumber) => {
      expect(revocationRequestSchema.parse({ ...base, orderNumber }).orderNumber).toBe(125);
    },
  );

  it("un número de pedido vacío es lo mismo que no ponerlo", () => {
    expect(revocationRequestSchema.parse({ ...base, orderNumber: "  " }).orderNumber).toBeUndefined();
  });

  it.each([["abc"], ["0"], ["-3"], ["12.5"], [12.5], ["99999999999"], ["2147483648"]])(
    "rechaza el número de pedido %o",
    (orderNumber) => {
      expect(revocationRequestSchema.safeParse({ ...base, orderNumber }).success).toBe(false);
    },
  );

  it("acepta un correo como contacto", () => {
    expect(revocationRequestSchema.parse({ ...base, contact: " ana@example.com " }).contact).toBe("ana@example.com");
  });

  it.each([["llamame"], ["123"], ["ana@"], [""]])("rechaza el contacto %o", (contact) => {
    expect(revocationRequestSchema.safeParse({ ...base, contact }).success).toBe(false);
  });

  it("pide nombre y limita el comentario", () => {
    expect(revocationRequestSchema.safeParse({ ...base, name: " " }).success).toBe(false);
    expect(revocationRequestSchema.safeParse({ ...base, message: "x".repeat(501) }).success).toBe(false);
  });

  it("ignora campos de más", () => {
    expect(revocationRequestSchema.parse({ ...base, status: "RESUELTA", code: "ARR-22222" })).not.toHaveProperty("status");
  });
});

describe("código de arrepentimiento", async () => {
  const { CODE_ALPHABET, CODE_PATTERN, generateRevocationCode } = await import("@/lib/revocation/code");

  it("tiene el formato ARR- y cinco caracteres", () => {
    for (let i = 0; i < 500; i++) expect(generateRevocationCode()).toMatch(CODE_PATTERN);
  });

  it("no usa caracteres que se confunden al dictarlos", () => {
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(new Set(CODE_ALPHABET).size).toBe(CODE_ALPHABET.length);
  });

  it("arma el código con el azar que recibe y no se repite en la práctica", () => {
    const sequence = [0, 1, 2, 3, CODE_ALPHABET.length - 1];
    expect(generateRevocationCode(() => sequence.shift()!)).toBe("ARR-2345Z");
    const codes = new Set(Array.from({ length: 200 }, () => generateRevocationCode()));
    expect(codes.size).toBeGreaterThanOrEqual(199);
  });
});
