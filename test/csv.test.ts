import { describe, expect, it } from "vitest";
import { decodeText, detectBinary } from "@/lib/csv/decode";
import { CsvError, detectDelimiter, isBlankRecord, parseCsv } from "@/lib/csv/parse";
import { neutralizeFormula, restoreFormula, toCsv } from "@/lib/csv/write";

const cells = (text: string) => parseCsv(text).records.map((r) => r.cells);

describe("lector de CSV", () => {
  it("separa por punto y coma y numera las filas", () => {
    const { delimiter, records } = parseCsv("sku;precio\nA;10\nB;20\n");
    expect(delimiter).toBe(";");
    expect(records).toEqual([
      { row: 1, cells: ["sku", "precio"] },
      { row: 2, cells: ["A", "10"] },
      { row: 3, cells: ["B", "20"] },
    ]);
  });

  it.each([
    ["sku;precio;stock\n", ";"],
    ["sku,precio,stock\n", ","],
    ["sku\tprecio\tstock\n", "\t"],
    // La coma dentro de comillas no cuenta.
    ['"código, interno";precio\n', ";"],
    // Un título suelto arriba de la tabla no confunde la detección.
    ["Listado de precios\nsku,precio\n", ","],
  ])("detecta el separador de %j", (text, expected) => {
    expect(detectDelimiter(text)).toBe(expected);
  });

  it("sin separadores en el encabezado devuelve null", () => {
    expect(detectDelimiter("sku\nA\n")).toBeNull();
  });

  it("respeta comillas, comillas escapadas y saltos de línea adentro", () => {
    expect(cells('sku;nombre\nA;"Pasta ""Niñas""; 500 g"\nB;"Dos\nlíneas"\n')).toEqual([
      ["sku", "nombre"],
      ["A", 'Pasta "Niñas"; 500 g'],
      ["B", "Dos\nlíneas"],
    ]);
  });

  it("acepta CRLF, CR solo y la última fila sin salto", () => {
    expect(cells("a;b\r\n1;2\r3;4")).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
    ]);
  });

  it("saca el BOM de UTF-8", () => {
    expect(cells("﻿sku;precio\nA;1")[0]).toEqual(["sku", "precio"]);
  });

  it("cuenta las filas vacías para que el número coincida con Excel", () => {
    const { records } = parseCsv("sku;precio\n\n;\nA;1\n");
    expect(records.map((r) => r.row)).toEqual([1, 2, 3, 4]);
    expect(records.filter(isBlankRecord).map((r) => r.row)).toEqual([2, 3]);
  });

  it("una fila con salto adentro ocupa un solo número", () => {
    const { records } = parseCsv('sku;nombre\nA;"uno\ndos"\nB;tres\n');
    expect(records.map((r) => r.row)).toEqual([1, 2, 3]);
  });

  it("conserva celdas vacías y separadores al final", () => {
    expect(cells("a;b;c\n1;;\n")).toEqual([
      ["a", "b", "c"],
      ["1", "", ""],
    ]);
  });

  it("toma literal una comilla en el medio de un campo", () => {
    expect(cells('a;b\n12" pizza;1\n')[1]).toEqual(['12" pizza', "1"]);
  });

  it("avisa las comillas sin cerrar con la fila donde empiezan", () => {
    expect(() => parseCsv('a;b\n1;2\n3;"sin cerrar\n')).toThrow(new CsvError("Hay comillas sin cerrar en la fila 3."));
  });

  it("corta si hay demasiadas filas", () => {
    expect(() => parseCsv("a\n1\n2\n3\n", { maxRecords: 3 })).toThrow(CsvError);
  });
});

describe("escritor de CSV", () => {
  it("usa BOM, punto y coma y CRLF", () => {
    expect(toCsv([["sku", "precio"], ["A", "10,50"]])).toBe("﻿sku;precio\r\nA;10,50\r\n");
  });

  it("pone entre comillas lo que tiene separador, comillas o saltos", () => {
    expect(toCsv([['Pasta "Niñas"; 500 g', "uno\ndos", "simple"]], { bom: false })).toBe(
      '"Pasta ""Niñas""; 500 g";"uno\ndos";simple\r\n',
    );
  });

  it("escribe vacío lo que es null o undefined", () => {
    expect(toCsv([["a", null, undefined, 0]], { bom: false })).toBe("a;;;0\r\n");
  });

  it.each(["=1+1", "+54 379", "-2", "@SUMA(A1)", "\tcelda", "\rcelda"])("neutraliza la fórmula %j", (value) => {
    const out = neutralizeFormula(value);
    expect(out).toBe(`'${value}`);
    expect(restoreFormula(out)).toBe(value);
  });

  it("no toca lo que no es fórmula", () => {
    expect(neutralizeFormula("Almendras")).toBe("Almendras");
    expect(restoreFormula("'Hola")).toBe("'Hola");
  });

  it("ida y vuelta: lo que escribe se lee igual", () => {
    const rows = [
      ["sku", "nombre", "precio"],
      ["VG-001", 'Leche "Biba"; almendras', "2200,00"],
      ["-RARO", "=HYPERLINK(\"http://x\")", "1,5"],
      ["B", "con\r\nsalto", ""],
    ];
    const back = parseCsv(toCsv(rows)).records.map((r) => r.cells.map(restoreFormula));
    expect(back).toEqual(rows);
  });
});

describe("decodificación del archivo", () => {
  const utf8 = (s: string) => new TextEncoder().encode(s);

  it("lee UTF-8 y saca el BOM", () => {
    expect(decodeText(utf8("﻿código;año"))).toEqual({ text: "código;año", encoding: "utf-8" });
  });

  it("si no es UTF-8 válido, lee Windows-1252 (CSV de Excel en español)", () => {
    // "código" en Windows-1252: la ó es 0xF3.
    const bytes = new Uint8Array([0x63, 0xf3, 0x64, 0x69, 0x67, 0x6f]);
    expect(decodeText(bytes)).toEqual({ text: "código", encoding: "windows-1252" });
  });

  it("lee UTF-16 con BOM", () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0x3b, 0x00, 0x62, 0x00]);
    expect(decodeText(bytes)).toEqual({ text: "a;b", encoding: "utf-16" });
    expect(detectBinary(bytes)).toBeNull();
  });

  it("reconoce un Excel renombrado y archivos binarios", () => {
    expect(detectBinary(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]))).toBe("excel");
    expect(detectBinary(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))).toBe("excel");
    expect(detectBinary(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]))).toBe("binary");
    expect(detectBinary(utf8("sku;precio\nA;1"))).toBeNull();
  });
});
