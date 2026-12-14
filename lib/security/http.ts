import "server-only";
import { clientIp, rateLimitSubject } from "./client-ip";
import { checkRateLimit, rateLimit, type RateLimitRule } from "./rate-limit";

/** Respuesta de error genérica: el detalle queda en los logs del servidor. */
export function errorResponse(status: number, message: string, headers?: HeadersInit): Response {
  return Response.json({ error: message }, { status, headers });
}

function tooManyRequests(retryAfterSeconds: number): Response {
  return errorResponse(429, "Demasiados pedidos. Probá de nuevo en un rato.", {
    "Retry-After": String(Math.max(1, retryAfterSeconds)),
  });
}

/** Límite en memoria, por instancia: para endpoints con firma o token, o muy consultados. */
export function limitByIp(request: Request, scope: string, limit: number, windowMs = 60_000): Response | null {
  const result = rateLimit(`${scope}:${rateLimitSubject(clientIp(request.headers))}`, limit, windowMs);
  return result.ok ? null : tooManyRequests(result.retryAfterSeconds);
}

/**
 * Límite compartido entre instancias (en la base). Revisa las reglas en orden
 * y corta en la primera que se pasa; las siguientes no se cuentan.
 */
export async function limitByIpShared(request: Request, rules: readonly RateLimitRule[]): Promise<Response | null> {
  const ip = clientIp(request.headers);
  for (const rule of rules) {
    const result = await checkRateLimit({ ...rule, ip });
    if (!result.ok) return tooManyRequests(result.retryAfterSeconds);
  }
  return null;
}

/** Lee el cuerpo JSON con un tope de tamaño. */
export async function readJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > maxBytes) throw new Error("Cuerpo demasiado grande");
  const text = await request.text();
  if (text.length > maxBytes) throw new Error("Cuerpo demasiado grande");
  return JSON.parse(text);
}
