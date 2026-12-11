import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env/server";

function sameSecret(a: string, b: string): boolean {
  // Se comparan hashes de igual largo para no filtrar el largo ni cortar antes.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Endpoints internos: aceptan `Authorization: Bearer <token>` con
 * INTERNAL_API_TOKEN o con CRON_SECRET (el que manda el programador de Vercel).
 */
export function isInternalRequest(request: Request): boolean {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) return false;
  const token = match[1];
  const secrets = [serverEnv.INTERNAL_API_TOKEN, process.env.CRON_SECRET].filter(
    (s): s is string => typeof s === "string" && s.length >= 16,
  );
  return secrets.some((secret) => sameSecret(token, secret));
}
