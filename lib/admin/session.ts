import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Sesión del panel: una cookie firmada con HMAC que solo guarda el vencimiento.
// No hay usuarios todavía: una sola contraseña para el local.

export const SESSION_COOKIE = "vergel_admin";
export const SESSION_HOURS = 8;
const VERSION = "v1";

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function equal(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function createSessionToken(secret: string, now = Date.now()): string {
  const payload = `${VERSION}.${now + SESSION_HOURS * 3_600_000}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(token: string | undefined, secret: string, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== VERSION || !/^\d{13}$/.test(parts[1])) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  if (!equal(parts[2], sign(payload, secret))) return false;
  return Number(parts[1]) > now;
}

export function checkPassword(input: string, expected: string): boolean {
  return equal(input, expected);
}
