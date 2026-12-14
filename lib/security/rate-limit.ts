import "server-only";
import { createHmac } from "node:crypto";
import { db } from "@/lib/db";
import { serverEnv } from "@/lib/env/server";
import { rateLimitSubject } from "./client-ip";

export { clientIp } from "./client-ip";

// Dos límites de pedidos por IP:
// - rateLimit(): en memoria (ventana deslizante). Cada instancia tiene su propia
//   memoria, así que es un freno básico; también es el respaldo del otro.
// - checkRateLimit(): compartido entre instancias en Postgres (ventana fija),
//   con la IP firmada con HMAC. Si falta la base o RATE_LIMIT_SECRET, o la base
//   falla, usa el de memoria.

const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  ok: boolean;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return { ok: false, retryAfterSeconds: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 10_000) buckets.clear();
  return { ok: true, retryAfterSeconds: 0 };
}

export interface RateLimitRule {
  /** Nombre corto del límite: minúsculas, números y guiones (ej.: "checkout-minute"). */
  scope: string;
  /** Pedidos permitidos por ventana. */
  limit: number;
  /** Largo de la ventana en milisegundos (mínimo 1 segundo). */
  windowMs: number;
}

export interface RateLimitInput extends RateLimitRule {
  /** IP del cliente, tal como la devuelve clientIp(). */
  ip: string;
  /** Hora de referencia; solo para las pruebas. */
  now?: Date;
}

const SCOPE = /^[a-z0-9-]{1,40}$/;

/** Clave del cupo: el alcance en claro y la IP (o su /64) firmada con HMAC-SHA256. */
function bucketKey(secret: string, { scope, windowMs }: RateLimitRule, subject: string): string {
  const mac = createHmac("sha256", secret).update(`${scope}\n${windowMs}\n${subject}`).digest("base64url");
  return `${scope}:${mac}`;
}

/**
 * Cuenta un pedido en la base con una sola sentencia atómica: si dos pedidos
 * llegan juntos, Postgres los ordena sobre la misma fila y no pueden pasar los
 * dos el límite. Cuando la ventana venció, arranca una nueva con este pedido.
 */
async function hitBucket(
  client: NonNullable<typeof db>,
  key: string,
  { limit, windowMs }: RateLimitRule,
  now: Date,
): Promise<RateLimitResult> {
  const expiresAt = new Date(now.getTime() + windowMs);
  const rows = await client.$queryRaw<{ count: number; expiresAt: Date }[]>`
    INSERT INTO "RateLimitBucket" ("key", "windowStart", "count", "expiresAt")
    VALUES (${key}, ${now}, 1, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "windowStart" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now}
        THEN EXCLUDED."windowStart" ELSE "RateLimitBucket"."windowStart" END,
      "count" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now}
        THEN 1 ELSE LEAST("RateLimitBucket"."count" + 1, 1000000000) END,
      "expiresAt" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now}
        THEN EXCLUDED."expiresAt" ELSE "RateLimitBucket"."expiresAt" END
    RETURNING "count", "expiresAt"`;
  const row = rows[0];
  if (!row) throw new Error("la base no devolvió el cupo");
  const count = Number(row.count);
  if (count <= limit) return { ok: true, retryAfterSeconds: 0 };
  const msLeft = new Date(row.expiresAt).getTime() - now.getTime();
  return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil(msLeft / 1000)) };
}

/**
 * Límite por IP compartido entre instancias. Usalo para todo lo que cuesta
 * caro o aparta stock (checkout, ingreso al panel).
 */
export async function checkRateLimit({ ip, now = new Date(), ...rule }: RateLimitInput): Promise<RateLimitResult> {
  if (!SCOPE.test(rule.scope) || !Number.isInteger(rule.limit) || rule.limit < 1 || !(rule.windowMs >= 1000)) {
    throw new Error(`Regla de límite inválida: ${rule.scope}`);
  }
  const subject = rateLimitSubject(ip);
  const secret = serverEnv.RATE_LIMIT_SECRET;
  if (db && secret) {
    try {
      return await hitBucket(db, bucketKey(secret, rule, subject), rule, now);
    } catch (error) {
      // Sin la IP ni la clave: solo el aviso técnico.
      console.warn(
        "[limites] la base no respondió, se usa el límite en memoria:",
        error instanceof Error ? error.message : "error",
      );
    }
  }
  return rateLimit(`${rule.scope}:${rule.windowMs}:${subject}`, rule.limit, rule.windowMs);
}

/** Borra los cupos vencidos. La llama la tarea programada; usa el índice de expiresAt. */
export async function purgeExpiredRateLimits(now = new Date()): Promise<number> {
  if (!db) return 0;
  const { count } = await db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: now } } });
  return count;
}
