// Lector de CSV según RFC 4180, con lo que suelen traer los archivos que
// guarda Excel: BOM de UTF-8, fin de línea CRLF, LF o CR, campos entre comillas
// (con comillas dobles escapadas y saltos de línea adentro) y separador ";",
// "," o tabulación. Sin dependencias: corre igual en el servidor y en las pruebas.

export type Delimiter = ";" | "," | "\t";

export interface CsvRecord {
  /** Número de fila como lo muestra Excel: el encabezado suele ser la 1. */
  row: number;
  cells: string[];
}

export interface ParsedCsv {
  delimiter: Delimiter;
  records: CsvRecord[];
}

export class CsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvError";
  }
}

const DELIMITERS: Delimiter[] = [";", "\t", ","];
const DETECT_LINES = 10;

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Elige el separador mirando el encabezado: la primera línea que tenga alguno
 * (así se saltea un título suelto arriba de la tabla). Cuenta solo lo que está
 * fuera de comillas. Si empatan, gana ";" (Excel en español), después
 * tabulación y por último coma.
 */
export function detectDelimiter(text: string): Delimiter | null {
  const counts: Record<Delimiter, number> = { ";": 0, "\t": 0, ",": 0 };
  let inQuotes = false;
  let lines = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === "\r" || ch === "\n") {
      if (DELIMITERS.some((d) => counts[d] > 0)) break;
      if (++lines >= DETECT_LINES) break;
      if (ch === "\r" && text[i + 1] === "\n") i++;
      continue;
    }
    if (ch === ";" || ch === "\t" || ch === ",") counts[ch]++;
  }
  let best: Delimiter | null = null;
  for (const d of DELIMITERS) {
    if (counts[d] > 0 && (best === null || counts[d] > counts[best])) best = d;
  }
  return best;
}

/**
 * Convierte el texto en filas de celdas. Cada fila lleva su número, contando
 * también las vacías, para que los errores coincidan con lo que se ve en Excel.
 * Tira CsvError si quedan comillas sin cerrar o si se pasa de `maxRecords`.
 */
export function parseCsv(input: string, options: { delimiter?: Delimiter; maxRecords?: number } = {}): ParsedCsv {
  const text = stripBom(input);
  const delimiter = options.delimiter ?? detectDelimiter(text) ?? ";";
  const maxRecords = options.maxRecords ?? Number.POSITIVE_INFINITY;

  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let field = "";
  let rowNumber = 1;
  let quoteRow = 1;
  let inQuotes = false;
  let atFieldStart = true;
  let sawQuote = false;

  const endField = () => {
    cells.push(field);
    field = "";
    atFieldStart = true;
    sawQuote = false;
  };
  const endRecord = () => {
    endField();
    records.push({ row: rowNumber, cells });
    if (records.length > maxRecords) throw new CsvError(`El archivo tiene más de ${maxRecords} filas.`);
    cells = [];
    rowNumber++;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch !== '"') {
        field += ch;
      } else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        inQuotes = false;
      }
      continue;
    }
    if (ch === '"' && atFieldStart) {
      inQuotes = true;
      sawQuote = true;
      atFieldStart = false;
      quoteRow = rowNumber;
      continue;
    }
    if (ch === delimiter) {
      endField();
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      endRecord();
      if (ch === "\r" && text[i + 1] === "\n") i++;
      continue;
    }
    // Lo que no sigue la norma (una comilla en el medio) se toma literal, como hace Excel.
    field += ch;
    atFieldStart = false;
  }

  if (inQuotes) throw new CsvError(`Hay comillas sin cerrar en la fila ${quoteRow}.`);
  // Última fila sin salto de línea al final.
  if (field !== "" || cells.length > 0 || sawQuote) endRecord();

  return { delimiter, records };
}

/** true si la fila no tiene nada (Excel suele agregar filas con solo separadores). */
export function isBlankRecord(record: CsvRecord): boolean {
  return record.cells.every((c) => c.trim() === "");
}
