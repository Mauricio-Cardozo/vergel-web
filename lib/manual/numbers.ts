// Números como los escribe la gente en Argentina ("1.234,50", "$ 1.234,50",
// "1,5" kilos) o como los exporta un sistema ("1234.5"). Se trabaja con los
// dígitos como texto para no arrastrar errores de coma flotante.

export interface ParsedNumber {
  negative: boolean;
  /** Parte entera sin ceros a la izquierda ("0" si no hay). */
  int: string;
  /** Decimales tal como vinieron (puede ser ""). */
  frac: string;
}

export type NumberParse = { status: "empty" } | { status: "invalid" } | { status: "ok"; value: ParsedNumber };

const SPACES = /[\s  ]+/g;
const CURRENCY_START = /^(ar\$|ars|\$)/i;
const CURRENCY_END = /(ar\$|ars|\$)$/i;

const count = (s: string, ch: string) => s.split(ch).length - 1;

/** Grupos de miles: el primero de 1 a 3 dígitos y los demás de 3 exactos. */
function validGroups(s: string, separator: string): boolean {
  const groups = s.split(separator);
  return /^\d{1,3}$/.test(groups[0]) && groups.slice(1).every((g) => /^\d{3}$/.test(g));
}

/**
 * Lee un número escrito a mano o exportado. Reglas:
 * - Con punto y coma a la vez, el último que aparece es el decimal ("1.234,50" o "1,234.50").
 * - Solo coma: una sola es decimal ("1,5"); varias son miles ("1,234,567").
 * - Solo punto: varios son miles ("1.234.567"); uno solo seguido de tres dígitos
 *   también es de miles, como se escribe acá ("1.234" es mil doscientos treinta y
 *   cuatro); si no, es decimal ("1234.5", "0.500").
 * - Acepta "$", "ARS", espacios (también los de Excel) y el signo menos o paréntesis.
 */
export function parseArNumber(raw: string): NumberParse {
  let s = raw.replace(SPACES, "");
  if (s === "") return { status: "empty" };

  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(CURRENCY_START, "").replace(CURRENCY_END, "");
  if (s.startsWith("-") || s.startsWith("+")) {
    negative = negative || s.startsWith("-");
    s = s.slice(1).replace(CURRENCY_START, "");
  }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return { status: "invalid" };

  const dots = count(s, ".");
  const commas = count(s, ",");
  let int: string;
  let frac: string;

  if (dots > 0 && commas > 0) {
    const decimal = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    if (count(s, decimal) > 1) return { status: "invalid" };
    const [intPart, fracPart] = s.split(decimal);
    if (!validGroups(intPart, thousands)) return { status: "invalid" };
    int = intPart.split(thousands).join("");
    frac = fracPart;
  } else if (commas > 0) {
    if (commas === 1) {
      [int, frac] = s.split(",");
    } else {
      if (!validGroups(s, ",")) return { status: "invalid" };
      int = s.split(",").join("");
      frac = "";
    }
  } else if (dots > 1) {
    if (!validGroups(s, ".")) return { status: "invalid" };
    int = s.split(".").join("");
    frac = "";
  } else if (dots === 1) {
    const [a, b] = s.split(".");
    if (b.length === 3 && /^[1-9]\d{0,2}$/.test(a)) {
      int = a + b;
      frac = "";
    } else {
      int = a;
      frac = b;
    }
  } else {
    int = s;
    frac = "";
  }

  if (int === "" && frac === "") return { status: "invalid" };
  int = int.replace(/^0+(?=\d)/, "") || "0";
  const isZero = /^0*$/.test(int + frac);
  return { status: "ok", value: { negative: negative && !isZero, int, frac } };
}

/** Cantidad de decimales que importan ("1,50" tiene 1). */
export function decimalPlaces(n: ParsedNumber): number {
  return n.frac.replace(/0+$/, "").length;
}

/** Redondea (la mitad hacia arriba) y devuelve el texto con `decimals` decimales: "1234.50". */
export function toFixedText(n: ParsedNumber, decimals: number): string {
  let int = n.int;
  let frac = n.frac;
  if (frac.length <= decimals) {
    frac = frac.padEnd(decimals, "0");
  } else {
    let digits = BigInt(int + frac.slice(0, decimals));
    if (Number(frac[decimals]) >= 5) digits += BigInt(1);
    const text = digits.toString().padStart(decimals + 1, "0");
    int = text.slice(0, text.length - decimals);
    frac = text.slice(text.length - decimals);
  }
  const body = decimals > 0 ? `${int}.${frac}` : int;
  return n.negative && /[1-9]/.test(body) ? `-${body}` : body;
}

/** Saca los ceros decimales que sobran: "12.500" → "12.5", "3.000" → "3". */
export function trimDecimalText(text: string): string {
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

type DecimalLike = string | number | { toFixed(decimals: number): string };

function fixed(value: DecimalLike, decimals: number): string {
  if (typeof value === "object") return value.toFixed(decimals);
  return Number(value).toFixed(decimals);
}

/** Precio como texto canónico para guardar o comparar: "1234.50". */
export const priceText = (value: DecimalLike) => fixed(value, 2);

/** Stock (unidades o kilos) como texto canónico: "12", "1.5", "0.125". */
export const stockText = (value: DecimalLike) => trimDecimalText(fixed(value, 3));

/**
 * Número con coma decimal y sin separador de miles, para precargar un campo o
 * escribir un CSV que Excel en español lea como número: "1234,5" o "1234,50".
 */
export function formatDecimalAr(value: DecimalLike, minDecimals: number, maxDecimals: number): string {
  let text = fixed(value, maxDecimals);
  if (text.includes(".")) {
    const [int, frac] = text.split(".");
    const trimmed = frac.replace(/0+$/, "").padEnd(minDecimals, "0");
    text = trimmed ? `${int}.${trimmed}` : int;
  }
  return text.replace(".", ",");
}
