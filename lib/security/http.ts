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

/** El cuerpo no se pudo leer: tipo, tamaño o JSON inválidos. */
export class BodyError extends Error {
  constructor(
    public readonly status: 400 | 413 | 415,
    message: string,
  ) {
    super(message);
    this.name = "BodyError";
  }
}

export interface ReadJsonOptions {
  /** Tope del cuerpo en bytes. */
  maxBytes?: number;
  /**
   * Acepta cualquier Content-Type. Solo para avisos firmados de servidor a
   * servidor (webhooks), donde el pedido no puede venir del navegador de nadie.
   */
  anyContentType?: boolean;
}

/** true si el Content-Type es application/json (con parámetros como charset o sin ellos). */
function isJsonContentType(header: string | null): boolean {
  return header?.split(";")[0].trim().toLowerCase() === "application/json";
}

/**
 * Lee el cuerpo JSON con un tope de tamaño. Exige Content-Type application/json:
 * otro sitio solo puede mandar ese tipo con una consulta previa (CORS) que nunca
 * aprobamos, así que un formulario o un fetch "simple" de otro sitio no pasa.
 */
export async function readJson(request: Request, options: ReadJsonOptions | number = {}): Promise<unknown> {
  const { maxBytes = 16_384, anyContentType = false } = typeof options === "number" ? { maxBytes: options } : options;
  if (!anyContentType && !isJsonContentType(request.headers.get("content-type"))) {
    throw new BodyError(415, "El cuerpo tiene que ser JSON");
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new BodyError(413, "Cuerpo demasiado grande");

  // Se corta mientras se lee: sin Content-Length (envío por partes) no se junta
  // en memoria más del tope.
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new BodyError(413, "Cuerpo demasiado grande");
      }
      chunks.push(value);
    }
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new BodyError(400, "JSON inválido");
  }
}

/** Respuesta genérica para un cuerpo que no se pudo leer. */
export function bodyErrorResponse(error: unknown): Response {
  if (error instanceof BodyError && error.status === 415) return errorResponse(415, "Pedido inválido");
  if (error instanceof BodyError && error.status === 413) return errorResponse(413, "Pedido demasiado grande");
  return errorResponse(400, "Pedido inválido");
}

/**
 * Corta los POST que otro sitio dispara desde el navegador de un visitante (CSRF).
 * Los navegadores actuales mandan Sec-Fetch-Site; los viejos, al menos Origin.
 * Sin ninguna de las dos no es un navegador: lo frenan el límite y la validación.
 */
export function rejectCrossSite(request: Request): Response | null {
  const forbidden = () => errorResponse(403, "Pedido no permitido");
  const site = request.headers.get("sec-fetch-site");
  if (site !== null) {
    // "none": lo inició la propia persona (barra de direcciones, marcador).
    return site === "same-origin" || site === "none" ? null : forbidden();
  }
  const origin = request.headers.get("origin");
  if (origin === null) return null;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return forbidden(); // incluye "null" (iframes aislados, archivos locales)
  }
  const hosts = [request.headers.get("host"), request.headers.get("x-forwarded-host")?.split(",")[0]]
    .filter((h): h is string => Boolean(h))
    .map((h) => h.trim().toLowerCase());
  return hosts.includes(originHost) ? null : forbidden();
}
