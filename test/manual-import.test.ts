import { describe, expect, it } from "vitest";
import { compactHeader, mapColumns } from "@/lib/manual/columns";
import {
  ImportFileError,
  MAX_IMPORT_ROWS,
  buildSummary,
  diffImport,
  parseUnit,
  readImportTable,
  type CurrentProduct,
} from "@/lib/manual/import";

const csv = (...lines: string[]) => lines.join("\r\n");

const product = (over: Partial<CurrentProduct> = {}): CurrentProduct => ({
  name: "Almendras",
  price: "1000.00",
  listPrice: null,
  stock: "10",
  unit: "unidad",
  ...over,
});

describe("mapColumns", () => {
  it("reconoce encabezados sin importar tildes, mayúsculas ni signos", () => {
    expect(compactHeader("Cód. Interno")).toBe("codinterno");
    const m = mapColumns(["CÓDIGO", "Descripción", "P.V.P.", "Stock Actual", "Rubro"]);
    expect(m.index).toEqual({ sku: 0, name: 1, price: 2, stock: 3 });
    expect(m.header.price).toBe("P.V.P.");
    expect(m.ignored).toEqual(["Rubro"]);
  });

  it("si hay dos columnas del mismo dato, gana la de más prioridad", () => {
    const m = mapColumns(["sku", "Precio", "Precio final", "precio_lista"]);
    expect(m.index.price).toBe(2);
    expect(m.index.listPrice).toBe(3);
    expect(m.ignored).toEqual(["Precio"]);
  });
});

describe("parseUnit", () => {
  it("acepta abreviaturas comunes", () => {
    expect(parseUnit("Kg.")).toBe("kg");
    expect(parseUnit("KILOS")).toBe("kg");
    expect(parseUnit("Un")).toBe("unidad");
    expect(parseUnit("litro")).toBeNull();
  });
});

describe("readImportTable", () => {
  it("lee números argentinos, encabezado debajo de un título y celdas de Excel", () => {
    const table = readImportTable(
      csv(
        "Lista de precios;;",
        "",
        "Código;Nombre;Precio;Stock;Unidad",
        '="00123";Almendras  peladas ;1.234,50;12;u',
        "VG-002;Nueces;2500;1,5;kg",
        "'=SUMA;Raro;10;1;u",
      ),
    );
    expect(table.headerRow).toBe(3);
    expect(table.delimiter).toBe(";");
    expect(table.rows).toEqual([
      { row: 4, sku: "00123", name: "Almendras peladas", price: "1234.50", stock: "12", unit: "unidad", warnings: [] },
      { row: 5, sku: "VG-002", name: "Nueces", price: "2500.00", stock: "1.5", unit: "kg", warnings: [] },
    ]);
    // "=SUMA" no es un código válido (lleva "="): se informa como error, no se ejecuta nada.
    expect(table.errors).toHaveLength(1);
    expect(table.errors[0].row).toBe(6);
  });

  it("junta los errores de cada fila y sigue con las demás", () => {
    const table = readImportTable(csv("sku,precio,stock,unidad", "A1,abc,-2,litro", "1.23E+11,10,1,u", "B2,100,-3,u"));
    expect(table.errors).toHaveLength(2);
    expect(table.errors[0].message).toMatch(/Precio inválido/);
    expect(table.errors[0].message).toMatch(/Unidad desconocida/);
    expect(table.errors[1].message).toMatch(/notación científica/);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]).toMatchObject({ sku: "B2", price: "100.00", stock: "0" });
    expect(table.rows[0].warnings[0]).toMatch(/Stock negativo/);
  });

  it("rechaza precios negativos", () => {
    const table = readImportTable(csv("sku;precio", "A1;-5"));
    expect(table.errors[0].message).toMatch(/negativo/);
  });

  it("celda vacía no cambia el dato; precio de lista vacío o 0 saca la oferta", () => {
    const table = readImportTable(csv("sku;precio;precio lista;stock", "A1;;0;", "A2;10;;3"));
    expect(table.rows[0]).toEqual({ row: 2, sku: "A1", listPrice: null, warnings: [] });
    expect(table.rows[1]).toEqual({ row: 3, sku: "A2", price: "10.00", listPrice: null, stock: "3", warnings: [] });
  });

  it("un código repetido no se aplica en ninguna fila", () => {
    const table = readImportTable(csv("sku;precio", "A1;10", "A2;20", "A1;30"));
    expect(table.rows.map((r) => r.sku)).toEqual(["A2"]);
    expect(table.errors.map((e) => e.row)).toEqual([2, 4]);
  });

  it("errores del archivo entero", () => {
    expect(() => readImportTable(csv("nombre;precio", "Almendras;10"))).toThrow(ImportFileError);
    expect(() => readImportTable(csv("sku;rubro", "A1;x"))).toThrow(/ninguna de precio/);
    expect(() => readImportTable(csv("sku;precio"))).toThrow(/no tiene productos/);
    expect(() => readImportTable(csv("sku;precio", 'A1;"10'))).toThrow(/comillas sin cerrar/);
    const big = ["sku;precio", ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `S${i};1`)];
    expect(() => readImportTable(csv(...big))).toThrow(/máximo es 5000/);
  });
});

describe("diffImport", () => {
  const rowsOf = (...lines: string[]) => readImportTable(csv("sku;nombre;precio;precio lista;stock", ...lines)).rows;

  it("separa nuevos, cambios y sin cambios; lo que no está en el archivo no aparece", () => {
    const current = new Map([
      ["A1", product()],
      ["A2", product({ name: "Nueces", price: "500.00", stock: "4" })],
      ["Z9", product({ name: "No está en el archivo" })],
    ]);
    const diff = diffImport(rowsOf("A1;Almendras;1000;;12", "A2;Nueces;500;;4", "N1;Pasas;300;;2"), current, new Set(["A1", "A2"]));
    expect(diff.unchanged).toBe(1);
    expect(diff.created.map((r) => r.sku)).toEqual(["N1"]);
    expect(diff.updated.map((r) => r.sku)).toEqual(["A1"]);
    expect(diff.updated[0].changes).toEqual([{ field: "stock", from: "10", to: "12" }]);
    expect(diff.ops).toEqual([
      { row: 2, sku: "A1", isNew: false, set: { stock: "12" } },
      { row: 4, sku: "N1", isNew: true, set: { name: "Pasas", price: "300.00", listPrice: null, stock: "2", unit: "unidad" } },
    ]);
    expect(diff.ops.some((o) => o.sku === "Z9")).toBe(false);
    expect(diff.notInSanity).toBe(1);
  });

  it("avisa precio 0 y saltos de más de 50 %", () => {
    const current = new Map([
      ["A1", product()],
      ["A2", product()],
      ["A3", product()],
    ]);
    const diff = diffImport(rowsOf("A1;;1600;;", "A2;;0;;", "A3;;1400;;"), current, null);
    expect(diff.warningCount).toBe(2);
    const bySku = new Map(diff.updated.map((r) => [r.sku, r.warnings]));
    expect(bySku.get("A1")![0]).toMatch(/más de 50 %/);
    expect(bySku.get("A2")![0]).toMatch(/Precio 0/);
    expect(bySku.get("A3")).toEqual([]);
    expect(diff.notInSanity).toBe(0);
  });

  it("producto nuevo sin precio o sin nombre es un error; sin precio ni stock se ignora", () => {
    const diff = diffImport(rowsOf("N1;Pasas;;;3", "N2;;100;;1", "N3;Solo nombre;;;"), new Map(), null);
    expect(diff.ops).toEqual([]);
    expect(diff.skipped).toBe(1);
    expect(diff.errors.map((e) => e.message)).toEqual(["Producto nuevo sin precio.", "Producto nuevo sin nombre."]);
  });

  it("el precio de lista que no supera al precio se descarta", () => {
    const current = new Map([["A1", product({ listPrice: "1200.00" })]]);
    const withColumn = diffImport(rowsOf("A1;;1000;900;"), current, null);
    expect(withColumn.ops[0].set).toEqual({ listPrice: null });
    // Sin columna de precio de lista: si el precio nuevo alcanza al de lista, también se saca.
    const rows = readImportTable(csv("sku;precio", "A1;1300")).rows;
    const noColumn = diffImport(rows, current, null);
    expect(noColumn.ops[0].set).toEqual({ price: "1300.00", listPrice: null });
  });

  it("buildSummary cuenta todo y lista las columnas usadas", () => {
    const table = readImportTable(csv("sku;precio;rubro", "A1;1600", "A2;x"));
    const diff = diffImport(table.rows, new Map([["A1", product()]]), null);
    const summary = buildSummary({ fileName: "lista.csv", encoding: "utf-8" }, table, diff);
    expect(summary.columns).toEqual([
      { field: "sku", header: "sku" },
      { field: "price", header: "precio" },
    ]);
    expect(summary.ignoredColumns).toEqual(["rubro"]);
    expect(summary.missingColumns).toEqual(["name", "listPrice", "stock", "unit"]);
    expect(summary.errorCount).toBe(1);
    expect(summary.warningCount).toBe(1);
    expect(summary.totalRows).toBe(2);
  });
});
