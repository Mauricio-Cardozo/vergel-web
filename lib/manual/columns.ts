// Qué columna del CSV es cada dato. No sabemos con qué encabezados exporta
// POSBerry, así que se aceptan varios nombres, sin importar mayúsculas, tildes,
// puntos ni guiones bajos ("Cód.", "CÓDIGO", "precio_lista").

export type ImportField = "sku" | "name" | "price" | "listPrice" | "stock" | "unit";

/** Encabezados aceptados por dato. Si hay dos columnas del mismo dato, gana la que aparece antes en la lista. */
export const COLUMN_ALIASES: Record<ImportField, readonly string[]> = {
  sku: ["sku", "código", "cod", "código interno", "cod interno"],
  name: ["nombre", "descripción", "producto", "artículo"],
  price: ["precio final", "precio de venta", "precio venta", "pvp", "precio"],
  listPrice: ["precio lista", "precio de lista", "precio anterior"],
  stock: ["stock", "stock actual", "cantidad", "existencia", "existencias", "saldo"],
  unit: ["unidad", "unidad de medida"],
};

export const FIELD_NAMES: Record<ImportField, string> = {
  sku: "código (SKU)",
  name: "nombre",
  price: "precio",
  listPrice: "precio de lista",
  stock: "stock",
  unit: "unidad",
};

/** "Cód. Interno" → "codinterno": sin tildes, mayúsculas, espacios ni signos. */
export function compactHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const ALIAS_RANK = new Map<string, { field: ImportField; rank: number }>();
for (const [field, aliases] of Object.entries(COLUMN_ALIASES) as [ImportField, readonly string[]][]) {
  aliases.forEach((alias, rank) => ALIAS_RANK.set(compactHeader(alias), { field, rank }));
}

export interface ColumnMapping {
  /** Índice de la columna de cada dato encontrado. */
  index: Partial<Record<ImportField, number>>;
  /** Encabezado tal como vino, para mostrar qué se usó. */
  header: Partial<Record<ImportField, string>>;
  /** Encabezados que no se usan. */
  ignored: string[];
}

export function mapColumns(header: string[]): ColumnMapping {
  const best = new Map<ImportField, { rank: number; column: number }>();
  header.forEach((title, column) => {
    const match = ALIAS_RANK.get(compactHeader(title));
    if (!match) return;
    const current = best.get(match.field);
    if (!current || match.rank < current.rank) best.set(match.field, { rank: match.rank, column });
  });

  const mapping: ColumnMapping = { index: {}, header: {}, ignored: [] };
  for (const [field, { column }] of best) {
    mapping.index[field] = column;
    mapping.header[field] = header[column].trim();
  }
  const used = new Set([...best.values()].map((b) => b.column));
  mapping.ignored = header.flatMap((title, column) => (used.has(column) || title.trim() === "" ? [] : [title.trim()]));
  return mapping;
}

/** Datos que se pueden actualizar desde el archivo (todo menos el código). */
export const UPDATE_FIELDS: ImportField[] = ["name", "price", "listPrice", "stock", "unit"];
