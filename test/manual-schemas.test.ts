import { describe, expect, it } from "vitest";
import { productFormSchema, productListQuerySchema, readFormFields } from "@/lib/manual/schemas";

const base = {
  sku: "VG-001",
  name: "  Leche de  almendras ",
  price: "1.234,50",
  listPrice: "",
  stock: "12",
  unit: "unidad",
  active: "on",
};

const errorsOf = (input: Record<string, string>) => {
  const result = productFormSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
};

describe("formulario de producto", () => {
  it("acepta números escritos en Argentina y los deja canónicos", () => {
    expect(productFormSchema.parse(base)).toEqual({
      sku: "VG-001",
      name: "Leche de almendras",
      price: "1234.50",
      listPrice: null,
      stock: "12.000",
      unit: "unidad",
      active: true,
    });
  });

  it.each([
    ["$ 1.234,50", "1234.50"],
    ["1234.5", "1234.50"],
    ["0,01", "0.01"],
    ["10.000.000", "10000000.00"],
  ])("precio %j → %s", (price, expected) => {
    expect(productFormSchema.parse({ ...base, price }).price).toBe(expected);
  });

  it.each([
    ["0", "mayor a 0"],
    ["-5", "negativo"],
    ["10.000.000,01", "no puede pasar de 10.000.000"],
    ["12,345", "hasta 2 decimales"],
    ["doce", "con números"],
    ["", "Completá el precio"],
  ])("rechaza el precio %j", (price, message) => {
    expect(errorsOf({ ...base, price }).price).toContain(message);
  });

  it("stock con hasta 3 decimales (kilos), cero permitido", () => {
    expect(productFormSchema.parse({ ...base, stock: "2,125", unit: "kg" }).stock).toBe("2.125");
    expect(productFormSchema.parse({ ...base, stock: "0" }).stock).toBe("0.000");
  });

  it.each([
    ["1.000.001", "no puede pasar de 1.000.000"],
    ["1,2345", "hasta 3 decimales"],
    ["-1", "negativo"],
  ])("rechaza el stock %j", (stock, message) => {
    expect(errorsOf({ ...base, stock }).stock).toContain(message);
  });

  it("el precio de lista tiene que ser mayor al precio para ser oferta", () => {
    expect(productFormSchema.parse({ ...base, listPrice: "1.500" }).listPrice).toBe("1500.00");
    expect(errorsOf({ ...base, listPrice: "1.000" }).listPrice).toContain("mayor que el precio");
    expect(errorsOf({ ...base, listPrice: "1.234,50" }).listPrice).toContain("mayor que el precio");
  });

  it("sin la casilla marcada no se vende", () => {
    expect(productFormSchema.parse({ ...base, active: "" }).active).toBe(false);
  });

  it.each([
    [{ sku: "<script>" }, "sku"],
    [{ sku: "" }, "sku"],
    [{ name: "   " }, "name"],
    [{ name: "x".repeat(121) }, "name"],
    [{ unit: "gramos" }, "unit"],
  ])("rechaza %o", (patch, field) => {
    expect(errorsOf({ ...base, ...patch })[field]).toBeTruthy();
  });

  it("lee el formulario como texto y descarta archivos", () => {
    const form = new FormData();
    form.set("sku", "VG-001");
    form.set("price", new Blob(["1"]), "precio.txt");
    expect(readFormFields(form, ["sku", "price", "stock"])).toEqual({ sku: "VG-001", price: "", stock: "" });
  });
});

describe("búsqueda del listado", () => {
  it("valida q y filtro, e ignora lo inválido", () => {
    expect(productListQuerySchema.parse({ q: "  almendras ", filtro: "sin-precio" })).toEqual({
      q: "almendras",
      filtro: "sin-precio",
    });
    expect(productListQuerySchema.parse({ q: "x".repeat(61), filtro: "todo" })).toEqual({});
    expect(productListQuerySchema.parse({ q: ["a", "b"] })).toEqual({});
  });
});
