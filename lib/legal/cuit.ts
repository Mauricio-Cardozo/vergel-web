// CUIT: 11 números, el último es el dígito verificador (módulo 11).
// Lo usan el Studio (para no publicar un CUIT mal tipeado) y las páginas legales.

const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

function digitsOf(value: string): string | null {
  const digits = value.replace(/[\s.-]/g, "");
  return /^\d{11}$/.test(digits) ? digits : null;
}

export function isValidCuit(value: string): boolean {
  const digits = digitsOf(value);
  if (!digits) return false;
  const sum = WEIGHTS.reduce((total, weight, i) => total + weight * Number(digits[i]), 0);
  const check = (11 - (sum % 11)) % 11;
  return check !== 10 && check === Number(digits[10]);
}

/** "20111111112" → "20-11111111-2". null si no es un CUIT válido. */
export function formatCuit(value: string): string | null {
  const digits = digitsOf(value);
  if (!digits || !isValidCuit(digits)) return null;
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits[10]}`;
}
