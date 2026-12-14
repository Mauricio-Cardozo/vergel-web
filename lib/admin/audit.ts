import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";

// Registro de auditoría del panel: quién hizo qué y cuándo.
// Va dentro de la misma transacción que el cambio cuando se puede: si el
// cambio se deshace, el registro también.

export interface AuditActor {
  /** null cuando no hay cuenta (por ejemplo, un login con un usuario que no existe). */
  userId: string | null;
  username: string;
}

export interface AuditEntry {
  /** Quién: sirve directamente lo que devuelve requireAdmin(). */
  actor: AuditActor;
  /** Qué pasó, con la forma "entidad.verbo": "user.create", "product.price_update". */
  action: string;
  /** Sobre qué: "user", "session", "product"… */
  entity: string;
  /** Id o código del afectado (id de usuario, SKU…). */
  entityId?: string | null;
  /** Lo necesario para entender el cambio. Nada de contraseñas, tokens ni datos de clientes. */
  detail?: Record<string, unknown> | null;
}

/** Sirve el cliente de Prisma o el de una transacción. */
export type AuditClient = Pick<Prisma.TransactionClient, "auditLog">;

export async function recordAudit(client: AuditClient, entry: AuditEntry): Promise<void> {
  await client.auditLog.create({
    data: {
      userId: entry.actor.userId,
      username: entry.actor.username.slice(0, 64),
      action: entry.action.slice(0, 64),
      entity: entry.entity.slice(0, 64),
      entityId: entry.entityId ? entry.entityId.slice(0, 128) : null,
      detail: entry.detail ? sanitizeAuditDetail(entry.detail) : undefined,
    },
  });
}

// Red de seguridad por si alguien pasa un campo sensible en el detalle.
const SENSITIVE_KEY = /pass|contrase|clave|secret|token|hash|cookie|authorization|api_?key/i;
const MAX_STRING = 200;
const MAX_ITEMS = 20;
const MAX_DEPTH = 3;

function clean(value: unknown, depth: number): Prisma.InputJsonValue | null | undefined {
  if (value === null) return null;
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value !== "object") return undefined;
  // Fechas y Decimal de Prisma se guardan como texto.
  if (typeof (value as { toJSON?: unknown }).toJSON === "function") {
    return clean((value as { toJSON: () => unknown }).toJSON(), depth);
  }
  if (depth >= MAX_DEPTH) return "…";
  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ITEMS)
      .map((item) => clean(item, depth + 1))
      .filter((item): item is Prisma.InputJsonValue => item !== undefined && item !== null);
  }
  const out: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, item] of Object.entries(value).slice(0, MAX_ITEMS)) {
    if (SENSITIVE_KEY.test(key)) continue;
    const cleaned = clean(item, depth + 1);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out;
}

/** Copia el detalle sin claves sensibles, con textos y listas acotados. */
export function sanitizeAuditDetail(detail: Record<string, unknown>): Prisma.InputJsonObject {
  const cleaned = clean(detail, 0);
  return cleaned && typeof cleaned === "object" && !Array.isArray(cleaned) ? (cleaned as Prisma.InputJsonObject) : {};
}

/** Nombres en castellano de las acciones conocidas, para la página de registro. */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  "auth.setup": "Creó la primera cuenta",
  "auth.login": "Entró al panel",
  "auth.login_failed": "Intento de entrada fallido",
  "auth.logout": "Salió del panel",
  "user.create": "Creó un usuario",
  "user.update": "Cambió nombre o rol de un usuario",
  "user.deactivate": "Desactivó un usuario",
  "user.reactivate": "Reactivó un usuario",
  "user.password_change": "Cambió su contraseña",
  "user.password_reset": "Puso una contraseña nueva a un usuario",
  "session.revoke": "Cerró una sesión",
};

export const AUDIT_ENTITY_LABEL: Record<string, string> = {
  user: "Usuario",
  session: "Sesión",
};

const DETAIL_KEY_LABEL: Record<string, string> = {
  reason: "motivo",
  username: "usuario",
  role: "rol",
  changed: "cambió",
  sessionsClosed: "sesiones cerradas",
};

const DETAIL_VALUE_LABEL: Record<string, string> = {
  unknown_user: "usuario inexistente",
  bad_password: "contraseña incorrecta",
  locked: "cuenta bloqueada",
  inactive: "cuenta desactivada",
  OWNER: "dueño",
  STAFF: "empleado",
  displayName: "nombre",
};

function describeValue(value: unknown): string {
  if (typeof value === "string") return DETAIL_VALUE_LABEL[value] ?? value;
  if (Array.isArray(value)) return value.map(describeValue).join(", ");
  if (value && typeof value === "object" && "from" in value && "to" in value) {
    return `${describeValue(value.from)} → ${describeValue(value.to)}`;
  }
  return JSON.stringify(value) ?? "";
}

/** Texto corto para mostrar el detalle: "rol: empleado → dueño · usuario: ana". */
export function describeAuditDetail(detail: unknown): string {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return "";
  return Object.entries(detail)
    .map(([key, value]) => `${DETAIL_KEY_LABEL[key] ?? key}: ${describeValue(value)}`)
    .join(" · ")
    .slice(0, 300);
}
