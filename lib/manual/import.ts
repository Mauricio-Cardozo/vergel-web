import { CsvError, isBlankRecord, parseCsv, type CsvRecord, type Delimiter } from "@/lib/csv/parse";
import { restoreFormula } from "@/lib/csv/write";
import { formatPrice } from "@/lib/format";
import { FIELD_NAMES, UPDATE_FIELDS, mapColumns, type ColumnMapping, type ImportField } from "./columns";
import { parseArNumber, toFixedText, trimDecimalText } from "./numbers";
import { MAX_NAME, MAX_PRICE, MAX_STOCK, SKU_PATTERN, cleanName, type Unit } from "./schemas";

// Importación de precios y stock desde un CSV (la lista que exporta POSBerry o
// una planilla). Todo acá es puro: leer, validar y comparar con lo cargado.
// Lo que se aplica después es exactamente lo que se mostró en la vista previa.

export const MAX_IMPORT_ROWS = 5000;
/** Un cambio de precio mayor a esto pide confirmación. */
export const PRICE_JUMP = 0.5;
const HEADER_SEARCH_ROWS = 10;
const MAX_LISTED_ERRORS = 500;

export class ImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFileError";
  }
}

/** Lo cargado hoy de un producto, con los números como texto canónico. */
export interface CurrentProduct {
  name: string;
  price: string;
  listPrice: string | null;
  stock: string;
  unit: string;
}

/** Una fila válida del archivo. undefined: la columna no está o la celda vino vacía (no se cambia). */
export interface ParsedRow {
  row: number;
  sku: string;
  name?: string;
  price?: string;
  /** null: la columna está y la celda vino vacía (sin oferta). */
  listPrice?: string | null;
  stock?: string;
  unit?: Unit;
  warnings: string[];
}

export interface RowIssue {
  row: number;
  sku: string | null;
  message: string;
}

/** Lo que se aplica de una fila: valores finales, no diferencias. */
export interface ImportOp {
  row: number;
  sku: string;
  isNew: boolean;
  set: { name?: string; price?: string; listPrice?: string | null; stock?: string; unit?: Unit };
}

export interface PreviewChange {
  field: Exclude<ImportField, "sku">;
  from: string | null;
  to: string | null;
}

export interface PreviewRow {
  row: number;
  sku: string;
  name: string;
  unit: string;
  changes: PreviewChange[];
  warnings: string[];
  /** null si no se pudo consultar Sanity. */
  inSanity: boolean | null;
}

export interface ImportSummary {
  fileName: string;
  encoding: string;
  delimiter: Delimiter;
  headerRow: number;
  columns: { field: ImportField; header: string }[];
  ignoredColumns: string[];
  missingColumns: ImportField[];
  totalRows: number;
  created: PreviewRow[];
  updated: PreviewRow[];
  unchanged: number;
  /** Filas de productos nuevos sin precio ni stock (por ejemplo, de una exportación): se ignoran. */
  skipped: number;
  errors: RowIssue[];
  errorCount: number;
  warningCount: number;
  notInSanity: number;
}

export interface ImportTable {
  delimiter: Delimiter;
  headerRow: number;
  mapping: ColumnMapping;
  rows: ParsedRow[];
  errors: RowIssue[];
  totalRows: number;
}

const UNIT_ALIASES: Record<string, Unit> = {
  u: "unidad",
  un: "unidad",
  uni: "unidad",
  unid: "unidad",
  unidad: "unidad",
  unidades: "unidad",
  cu: "unidad",
  kg: "kg",
  kgs: "kg",
  kilo: "kg",
  kilos: "kg",
  kilogramo: "kg",
  kilogramos: "kg",
};

export function parseUnit(raw: string): Unit | null {
  const key = raw.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]/g, "");
  return UNIT_ALIASES[key] ?? null;
}

const quoteRaw = (raw: string) => `«${raw.length > 30 ? `${raw.slice(0, 30)}…` : raw}»`;

/** Saca los agregados de Excel: ="00123" (para no perder ceros) y el apóstrofo contra fórmulas. */
function cleanCell(raw: string): string {
  const unwrapped = /^="([\s\S]*)"$/.exec(raw.trim())?.[1] ?? raw;
  return restoreFormula(unwrapped.trim()).trim();
}

function checkSku(raw: string): { sku: string } | { error: string } {
  const sku = cleanCell(raw);
  if (sku === "") return { error: "Falta el código." };
  if (/^\d+([.,]\d+)?e[+-]?\d+$/i.test(sku)) {
    return {
      error: `El código ${quoteRaw(sku)} quedó en notación científica: en Excel poné la columna como Texto y volvé a guardar.`,
    };
  }
  if (!SKU_PATTERN.test(sku)) {
    return { error: `Código inválido ${quoteRaw(sku)}: solo letras, números, punto, guion y guion bajo, hasta 40.` };
  }
  return { sku };
}

type Amount = { value: string | null } | { error: string };

/** Lee un precio o un stock de una celda. value null: celda vacía. */
function readAmount(raw: string, label: string, decimals: number, max: number): Amount & { negative?: boolean } {
  const parsed = parseArNumber(cleanCell(raw));
  if (parsed.status === "empty") return { value: null };
  if (parsed.status === "invalid") return { error: `${label} inválido ${quoteRaw(raw.trim())}.` };
  const value = toFixedText({ ...parsed.value, negative: false }, decimals);
  if (Number(value) > max) return { error: `${label} fuera de rango ${quoteRaw(raw.trim())}.` };
  return { value, negative: parsed.value.negative && Number(value) > 0 };
}

/** Busca el encabezado en las primeras filas (puede haber un título arriba) y devuelve su posición. */
function findHeader(records: CsvRecord[]): { position: number; mapping: ColumnMapping } | null {
  let seen = 0;
  for (let position = 0; position < records.length && seen < HEADER_SEARCH_ROWS; position++) {
    if (isBlankRecord(records[position])) continue;
    seen++;
    const mapping = mapColumns(records[position].cells);
    if (mapping.index.sku !== undefined) return { position, mapping };
  }
  return null;
}

/**
 * Primer paso: texto del archivo → filas válidas y errores por fila. Los
 * problemas del archivo entero (sin columna de código, demasiadas filas,
 * comillas sin cerrar) salen como ImportFileError con un mensaje para la persona.
 */
export function readImportTable(text: string): ImportTable {
  let parsed;
  try {
    parsed = parseCsv(text, { maxRecords: MAX_IMPORT_ROWS + 1000 });
  } catch (error) {
    if (error instanceof CsvError) throw new ImportFileError(error.message);
    throw error;
  }

  const header = findHeader(parsed.records);
  if (!header) {
    throw new ImportFileError(
      "No encontramos la columna del código. El encabezado tiene que tener una columna SKU, Código o Cód. (y las de precio o stock).",
    );
  }
  const { mapping } = header;
  if (!UPDATE_FIELDS.some((f) => mapping.index[f] !== undefined)) {
    throw new ImportFileError("El archivo tiene la columna del código, pero ninguna de precio, stock, nombre o unidad.");
  }

  const data = parsed.records.slice(header.position + 1).filter((r) => !isBlankRecord(r));
  if (data.length === 0) throw new ImportFileError("El archivo no tiene productos debajo del encabezado.");
  if (data.length > MAX_IMPORT_ROWS) {
    throw new ImportFileError(`El archivo tiene ${data.length} productos y el máximo es ${MAX_IMPORT_ROWS}. Dividilo en partes.`);
  }

  const cell = (record: CsvRecord, field: ImportField): string | undefined => {
    const index = mapping.index[field];
    return index === undefined ? undefined : (record.cells[index] ?? "");
  };

  const rows: ParsedRow[] = [];
  const errors: RowIssue[] = [];
  for (const record of data) {
    const problems: string[] = [];
    const warnings: string[] = [];
    const skuCheck = checkSku(cell(record, "sku") ?? "");
    const sku = "sku" in skuCheck ? skuCheck.sku : null;
    if ("error" in skuCheck) problems.push(skuCheck.error);

    const row: ParsedRow = { row: record.row, sku: sku ?? "", warnings };

    const rawName = cell(record, "name");
    if (rawName !== undefined) {
      const name = cleanName(cleanCell(rawName)).slice(0, MAX_NAME);
      if (name) row.name = name;
    }

    const rawPrice = cell(record, "price");
    if (rawPrice !== undefined) {
      const price = readAmount(rawPrice, "Precio", 2, MAX_PRICE);
      if ("error" in price) problems.push(price.error);
      else if (price.negative) problems.push("El precio no puede ser negativo.");
      else if (price.value !== null) row.price = price.value;
    }

    const rawList = cell(record, "listPrice");
    if (rawList !== undefined) {
      const list = readAmount(rawList, "Precio de lista", 2, MAX_PRICE);
      if ("error" in list) problems.push(list.error);
      else if (list.negative) problems.push("El precio de lista no puede ser negativo.");
      // Vacío o 0: sin oferta.
      else row.listPrice = list.value !== null && Number(list.value) > 0 ? list.value : null;
    }

    const rawStock = cell(record, "stock");
    if (rawStock !== undefined) {
      const stock = readAmount(rawStock, "Stock", 3, MAX_STOCK);
      if ("error" in stock) problems.push(stock.error);
      else if (stock.value !== null) {
        if (stock.negative) {
          warnings.push(`Stock negativo en el archivo (${rawStock.trim()}): se carga 0.`);
          row.stock = "0";
        } else {
          row.stock = trimDecimalText(stock.value);
        }
      }
    }

    const rawUnit = cell(record, "unit");
    if (rawUnit !== undefined && cleanCell(rawUnit) !== "") {
      const unit = parseUnit(cleanCell(rawUnit));
      if (unit) row.unit = unit;
      else problems.push(`Unidad desconocida ${quoteRaw(rawUnit.trim())}: usá unidad o kg.`);
    }

    if (problems.length > 0) errors.push({ row: record.row, sku, message: problems.join(" ") });
    else rows.push(row);
  }

  // Un código repetido no se aplica: no sabemos cuál de las filas vale.
  const rowsBySku = new Map<string, number[]>();
  for (const r of rows) rowsBySku.set(r.sku, [...(rowsBySku.get(r.sku) ?? []), r.row]);
  const unique = rows.filter((r) => {
    const all = rowsBySku.get(r.sku)!;
    if (all.length === 1) return true;
    errors.push({ row: r.row, sku: r.sku, message: `Código repetido (filas ${all.join(", ")}): no se aplica ninguna.` });
    return false;
  });

  return {
    delimiter: parsed.delimiter,
    headerRow: parsed.records[header.position].row,
    mapping,
    rows: unique,
    errors: errors.sort((a, b) => a.row - b.row),
    totalRows: data.length,
  };
}

const sameNumber = (a: string | null, b: string | null) => (a === null || b === null ? a === b : Number(a) === Number(b));

/**
 * Segundo paso: compara las filas con lo cargado. Devuelve lo que se va a
 * aplicar y la vista previa: nuevos, cambios (antes → después), sin cambios,
 * errores y avisos que piden confirmación (precio 0 o un salto de más de 50 %).
 * Lo que no está en el archivo no aparece: nunca se desactiva solo.
 */
export function diffImport(
  rows: ParsedRow[],
  current: Map<string, CurrentProduct>,
  sanitySkus: Set<string> | null,
): Pick<ImportSummary, "created" | "updated" | "unchanged" | "skipped" | "warningCount" | "notInSanity"> & {
  ops: ImportOp[];
  errors: RowIssue[];
} {
  const ops: ImportOp[] = [];
  const created: PreviewRow[] = [];
  const updated: PreviewRow[] = [];
  const errors: RowIssue[] = [];
  let unchanged = 0;
  let skipped = 0;

  for (const r of rows) {
    const before = current.get(r.sku);
    const warnings = [...r.warnings];
    const inSanity = sanitySkus ? sanitySkus.has(r.sku) : null;

    if (!before) {
      if (r.price === undefined && r.stock === undefined && !r.listPrice) {
        skipped++;
        continue;
      }
      const missing = [r.price === undefined ? "precio" : null, r.name ? null : "nombre"].filter(Boolean);
      if (missing.length > 0) {
        errors.push({ row: r.row, sku: r.sku, message: `Producto nuevo sin ${missing.join(" ni ")}.` });
        continue;
      }
      const price = r.price!;
      const listPrice = r.listPrice && Number(r.listPrice) > Number(price) ? r.listPrice : null;
      const stock = r.stock ?? "0";
      const unit = r.unit ?? "unidad";
      if (Number(price) === 0) warnings.push("Precio 0: no se va a vender en la web.");
      const changes: PreviewChange[] = [
        { field: "price", from: null, to: price },
        { field: "stock", from: null, to: stock },
      ];
      if (listPrice) changes.push({ field: "listPrice", from: null, to: listPrice });
      ops.push({ row: r.row, sku: r.sku, isNew: true, set: { name: r.name!, price, listPrice, stock, unit } });
      created.push({ row: r.row, sku: r.sku, name: r.name!, unit, changes, warnings, inSanity });
      continue;
    }

    const set: ImportOp["set"] = {};
    const changes: PreviewChange[] = [];
    if (r.name !== undefined && r.name !== before.name) {
      set.name = r.name;
      changes.push({ field: "name", from: before.name, to: r.name });
    }
    if (r.price !== undefined && !sameNumber(r.price, before.price)) {
      set.price = r.price;
      changes.push({ field: "price", from: before.price, to: r.price });
      const oldPrice = Number(before.price);
      const newPrice = Number(r.price);
      if (newPrice === 0) {
        warnings.push("Precio 0: deja de venderse en la web.");
      } else if (oldPrice > 0 && Math.abs(newPrice - oldPrice) / oldPrice > PRICE_JUMP) {
        warnings.push(`El precio cambia más de 50 % (${formatPrice(oldPrice)} → ${formatPrice(newPrice)}).`);
      }
    }
    if (r.listPrice !== undefined) {
      const price = set.price ?? before.price;
      const listPrice = r.listPrice !== null && Number(r.listPrice) > Number(price) ? r.listPrice : null;
      if (!sameNumber(listPrice, before.listPrice)) {
        set.listPrice = listPrice;
        changes.push({ field: "listPrice", from: before.listPrice, to: listPrice });
      }
    } else if (set.price !== undefined && before.listPrice !== null && Number(before.listPrice) <= Number(set.price)) {
      // Sin columna de precio de lista: si el precio nuevo alcanza al de lista, la oferta ya no tiene sentido.
      set.listPrice = null;
      changes.push({ field: "listPrice", from: before.listPrice, to: null });
    }
    if (r.stock !== undefined && !sameNumber(r.stock, before.stock)) {
      set.stock = r.stock;
      changes.push({ field: "stock", from: before.stock, to: r.stock });
    }
    if (r.unit !== undefined && r.unit !== before.unit) {
      set.unit = r.unit;
      changes.push({ field: "unit", from: before.unit, to: r.unit });
    }

    if (changes.length === 0) {
      unchanged++;
      continue;
    }
    ops.push({ row: r.row, sku: r.sku, isNew: false, set });
    updated.push({ row: r.row, sku: r.sku, name: set.name ?? before.name, unit: set.unit ?? before.unit, changes, warnings, inSanity });
  }

  const shown = [...created, ...updated];
  return {
    ops,
    errors,
    created,
    updated,
    unchanged,
    skipped,
    warningCount: shown.reduce((sum, r) => sum + r.warnings.length, 0),
    notInSanity: shown.filter((r) => r.inSanity === false).length,
  };
}

/** Junta los dos pasos en el resumen que se guarda con el lote y se muestra en la vista previa. */
export function buildSummary(
  meta: { fileName: string; encoding: string },
  table: ImportTable,
  diff: ReturnType<typeof diffImport>,
): ImportSummary {
  const errors = [...table.errors, ...diff.errors].sort((a, b) => a.row - b.row);
  const fields = Object.keys(FIELD_NAMES) as ImportField[];
  return {
    fileName: meta.fileName,
    encoding: meta.encoding,
    delimiter: table.delimiter,
    headerRow: table.headerRow,
    columns: fields.flatMap((field) => {
      const header = table.mapping.header[field];
      return header === undefined ? [] : [{ field, header }];
    }),
    ignoredColumns: table.mapping.ignored,
    missingColumns: fields.filter((f) => table.mapping.index[f] === undefined),
    totalRows: table.totalRows,
    created: diff.created,
    updated: diff.updated,
    unchanged: diff.unchanged,
    skipped: diff.skipped,
    errors: errors.slice(0, MAX_LISTED_ERRORS),
    errorCount: errors.length,
    warningCount: diff.warningCount,
    notInSanity: diff.notInSanity,
  };
}
