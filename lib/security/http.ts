import "server-only";
import { clientIp, rateLimitSubject } from "./client-ip";
import { rateLimit } from "./rate-limit";

/** Respuesta de error genérica: el detalle queda en los logs del servidor. */
export function errorResponse(status: number, message: string, headers?: HeadersInit): Response {
  return Response.json({ error: message }, { status, headers });
}

export function limitByIp(request: Request, scope: string, limit: number, windowMs = 60_000): Response | null {
  const result = rateLimit(`${scope}:${rateLimitSubject(clientIp(request.headers))}`, limit, windowMs);
  if (result.ok) return null;
  return errorResponse(429, "Demasiados pedidos. Probá de nuevo en un rato.", {
    "Retry-After": String(result.retryAfterSeconds),
  });
}

/** Lee el cuerpo JSON con un tope de tamaño. */
export async function readJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > maxBytes) throw new Error("Cuerpo demasiado grande");
  const text = await request.text();
  if (text.length > maxBytes) throw new Error("Cuerpo demasiado grande");
  return JSON.parse(text);
}
