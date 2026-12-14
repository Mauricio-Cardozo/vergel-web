import "server-only";
import { z } from "zod";

// Variables secretas: solo existen en el servidor.
// Todas son opcionales para que el sitio compile sin ellas; cada módulo que
// las necesita pide la suya con `requireEnv()` y falla con un mensaje claro.

const optional = z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional());

const schema = z.object({
  SANITY_API_READ_TOKEN: optional,
  SANITY_REVALIDATE_SECRET: optional,
  DATABASE_URL: optional,
  DIRECT_URL: optional,
  MP_ACCESS_TOKEN: optional,
  MP_WEBHOOK_SECRET: optional,
  INTERNAL_API_TOKEN: optional,
  ERP_API_URL: optional,
  ERP_API_KEY: optional,
  // Panel /admin: contraseña de al menos 12 caracteres y secreto para firmar la sesión.
  ADMIN_PASSWORD: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(12).optional()),
  ADMIN_SESSION_SECRET: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  // Firma (HMAC) las claves del límite de pedidos guardado en la base, para no guardar IPs.
  RATE_LIMIT_SECRET: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  // Cabecera de la que se toma la IP del cliente (ej.: x-real-ip). Vacía: se elige según la plataforma.
  TRUSTED_IP_HEADER: z.preprocess(
    (v) => (v === "" ? undefined : typeof v === "string" ? v.trim().toLowerCase() : v),
    z.string().regex(/^[a-z0-9-]{1,64}$/).optional(),
  ),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  throw new Error(
    `Variables de servidor inválidas: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`,
  );
}

export const serverEnv = result.data;

export type ServerEnvName = keyof typeof serverEnv;

export function requireEnv(name: ServerEnvName): string {
  const value = serverEnv[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}
