// Escritor de CSV para abrir con Excel en Argentina: BOM de UTF-8 (si no,
// Excel muestra mal las tildes), separador ";" y fin de línea CRLF.

// Una celda que empieza con estos caracteres puede ejecutarse como fórmula
// en Excel o Sheets (inyección CSV). Se le antepone un apóstrofo.
const FORMULA_START = /^[=+\-@\t\r]/;

export type Cell = string | number | null | undefined;

export function neutralizeFormula(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

/** Deshace neutralizeFormula al leer un CSV que exportó la propia tienda. */
export function restoreFormula(value: string): string {
  return value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value;
}

function escapeCell(value: string, delimiter: string): string {
  const needsQuotes = value.includes(delimiter) || /["\r\n]/.test(value);
  return needsQuotes ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: Cell[][], options: { delimiter?: string; bom?: boolean } = {}): string {
  const delimiter = options.delimiter ?? ";";
  const lines = rows.map((row) =>
    row.map((cell) => escapeCell(neutralizeFormula(cell === null || cell === undefined ? "" : String(cell)), delimiter)).join(delimiter),
  );
  return `${options.bom === false ? "" : "﻿"}${lines.join("\r\n")}\r\n`;
}
