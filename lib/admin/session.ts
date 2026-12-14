import { createHash, randomBytes } from "node:crypto";

// Sesiones del panel guardadas en la base (AdminSession).
// La cookie lleva 32 bytes al azar; la base guarda solo su sha256, así que con
// una copia de la base no se puede entrar. Salir o desactivar a alguien corta
// la sesión en el acto, aunque la cookie siga en el navegador.

export const SESSION_COOKIE = "vergel_admin";
/** Duración máxima desde que entrás, uses el panel o no. */
export const SESSION_MAX_AGE_MS = 8 * 60 * 60_000;
/** Sin usar el panel durante este tiempo, la sesión se cierra. */
export const SESSION_IDLE_MS = 2 * 60 * 60_000;
/** El último uso se guarda a lo sumo cada 5 minutos para no escribir en cada página. */
export const SESSION_TOUCH_MS = 5 * 60_000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function createSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Id de la sesión en la base: sha256 (hex) del token de la cookie. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isWellFormedToken(token: string | null | undefined): token is string {
  return typeof token === "string" && TOKEN_PATTERN.test(token);
}

export interface SessionStatus {
  revokedAt: Date | null;
  expiresAt: Date;
  lastSeenAt: Date;
  userActive: boolean;
}

export type SessionProblem = "revoked" | "expired" | "idle" | "inactive_user";

/** Por qué una sesión ya no sirve, o null si sirve. */
export function sessionProblem(session: SessionStatus, now: Date): SessionProblem | null {
  if (session.revokedAt) return "revoked";
  if (session.expiresAt.getTime() <= now.getTime()) return "expired";
  if (now.getTime() - session.lastSeenAt.getTime() >= SESSION_IDLE_MS) return "idle";
  if (!session.userActive) return "inactive_user";
  return null;
}

export function shouldTouchSession(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= SESSION_TOUCH_MS;
}

/** Opciones de la cookie: solo viaja a /admin, no la lee JavaScript y no sale a otros sitios. */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/admin",
    maxAge: SESSION_MAX_AGE_MS / 1000,
  };
}
