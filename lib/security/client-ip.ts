import "server-only";
import { isIP } from "node:net";
import { serverEnv } from "@/lib/env/server";

// IP del cliente para los límites de pedidos.
//
// Cualquiera puede mandar X-Forwarded-For o X-Real-IP con lo que quiera: solo
// sirve la cabecera que la plataforma pisa con la IP de la conexión. Y como la
// que pisa una plataforma se puede inventar en otra, se elige por plataforma:
//
// 1. TRUSTED_IP_HEADER, si está configurada (servidor propio, o para fijarla a mano).
// 2. Netlify: x-nf-client-connection-ip. Netlify la pisa; x-real-ip y el primer
//    valor de x-forwarded-for, en cambio, llegan tal cual los manda el cliente.
// 3. Vercel: x-real-ip. Vercel pisa x-forwarded-for y x-real-ip con la IP real.
// 4. Local o servidor propio sin configurar: x-real-ip o el último salto de
//    x-forwarded-for (el que agrega el proxy). Solo es confiable si el proxy los pisa.

/** Lo que devuelve clientIp() cuando no hay una IP confiable: esos pedidos comparten cupo. */
export const UNKNOWN_IP = "desconocida";

/** Largo máximo de una IP escrita (IPv6 con IPv4 incrustada y puerto entra holgada). */
const MAX_IP_LENGTH = 64;

export type Platform = "netlify" | "vercel" | "other";

/** Plataforma en la que corre el servidor, según lo que existe en tiempo de ejecución. */
export function detectPlatform(env: NodeJS.ProcessEnv = process.env): Platform {
  // Variable de sistema de Vercel: está en el build y en las funciones.
  if (env.VERCEL === "1") return "vercel";
  // En las funciones de Netlify no existe NETLIFY (solo en el build), pero sí el
  // global `Netlify` y las variables de solo lectura SITE_ID y SITE_NAME.
  if ("Netlify" in globalThis || (env.SITE_ID && env.SITE_NAME)) return "netlify";
  return "other";
}

/** Valida y normaliza una IP (v4 o v6). Devuelve null si no parece una IP. */
export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (value.length === 0 || value.length > MAX_IP_LENGTH) return null;

  // Algunos proxies agregan el puerto: "[2001:db8::1]:443" o "203.0.113.7:51234".
  const bracketed = /^\[([0-9a-fA-F:.]+)\](?::\d{1,5})?$/.exec(value);
  if (bracketed) value = bracketed[1];
  else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d{1,5}$/.test(value)) value = value.slice(0, value.lastIndexOf(":"));

  switch (isIP(value)) {
    case 4:
      return value;
    case 6: {
      // Con zona (fe80::1%eth0) no es una dirección pública.
      if (value.includes("%")) return null;
      const lower = value.toLowerCase();
      // IPv4 escrita como IPv6 (::ffff:203.0.113.7): se cuenta como la IPv4.
      const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(lower);
      return mapped && isIP(mapped[1]) === 4 ? mapped[1] : lower;
    }
    default:
      return null;
  }
}

/** Último valor de una lista separada por comas: el que agregó el proxy más cercano. */
function lastValue(header: string | null): string | null {
  if (header === null) return null;
  return header.slice(header.lastIndexOf(",") + 1);
}

function ipFrom(headers: Headers, name: string): string | null {
  return normalizeIp(lastValue(headers.get(name)));
}

/** IP del cliente tomada solo de una cabecera confiable; null si no hay una válida. */
export function trustedClientIp(headers: Headers): string | null {
  const configured = serverEnv.TRUSTED_IP_HEADER;
  if (configured) return ipFrom(headers, configured);
  switch (detectPlatform()) {
    case "netlify":
      return ipFrom(headers, "x-nf-client-connection-ip");
    case "vercel":
      return ipFrom(headers, "x-real-ip") ?? ipFrom(headers, "x-vercel-forwarded-for");
    default:
      return ipFrom(headers, "x-real-ip") ?? ipFrom(headers, "x-forwarded-for");
  }
}

let warned = false;

/**
 * IP del cliente para los límites. No se guarda ni se loguea en claro.
 * Sin una IP confiable devuelve "desconocida" y esos pedidos comparten un mismo cupo.
 */
export function clientIp(headers: Headers): string {
  const ip = trustedClientIp(headers);
  if (ip) return ip;
  if (!warned) {
    warned = true;
    console.warn("[seguridad] no llegó la IP del cliente en una cabecera confiable: revisá TRUSTED_IP_HEADER");
  }
  return UNKNOWN_IP;
}

/** Expande una IPv6 ya validada a sus 8 grupos. */
function ipv6Groups(ip: string): string[] {
  const [head, tail] = ip.split("::") as [string, string?];
  const groups = (part: string | undefined) => {
    if (!part) return [];
    const parts = part.split(":");
    // Una IPv4 incrustada al final ocupa dos grupos.
    if (parts[parts.length - 1].includes(".")) parts.splice(-1, 1, "0", "0");
    return parts;
  };
  const left = groups(head);
  const right = groups(tail);
  const zeros = tail === undefined ? [] : Array<string>(8 - left.length - right.length).fill("0");
  return [...left, ...zeros, ...right].map((g) => parseInt(g, 16).toString(16));
}

/**
 * A quién se le cuenta un límite. Con IPv6 cada conexión suele tener un /64
 * entero y podría estrenar dirección en cada pedido: se cuenta por prefijo /64.
 */
export function rateLimitSubject(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  return `${ipv6Groups(ip).slice(0, 4).join(":")}::/64`;
}
