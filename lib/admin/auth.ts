import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { serverEnv } from "@/lib/env/server";
import { findSession, needsSetup, type AdminIdentity, type CurrentSession } from "./accounts";
import { SESSION_COOKIE, isWellFormedToken } from "./session";

export type { AdminIdentity } from "./accounts";

// Autenticación del panel para páginas y acciones del servidor.
// Cada página y cada acción llama a requireAdmin() o requireOwner() por su cuenta:
// las acciones del servidor son endpoints públicos y el layout no alcanza.

/** Sesión de este pedido (se consulta una sola vez por render). */
export const getCurrentSession = cache(async (): Promise<CurrentSession | null> => {
  if (!db) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isWellFormedToken(token)) return null;
  return findSession(db, token);
});

export async function getAdmin(): Promise<AdminIdentity | null> {
  return (await getCurrentSession())?.identity ?? null;
}

/** Como requireAdmin(), pero devuelve también el id de la sesión actual. */
export async function requireSession(): Promise<CurrentSession> {
  const session = await getCurrentSession();
  if (!session) redirect("/admin/login");
  return session;
}

/** Sin sesión válida, al login. Devuelve quién está usando el panel. */
export async function requireAdmin(): Promise<AdminIdentity> {
  return (await requireSession()).identity;
}

/** Como requireAdmin(), pero solo para dueños: los demás vuelven al inicio del panel. */
export async function requireOwner(): Promise<AdminIdentity> {
  const admin = await requireAdmin();
  if (admin.role !== "OWNER") redirect("/admin");
  return admin;
}

/**
 * Estado del panel para la página de login:
 * - "no-db": falta DATABASE_URL.
 * - "needs-key": no hay cuentas y falta la clave de instalación (ADMIN_PASSWORD).
 * - "setup": no hay cuentas; se puede crear la primera con la clave de instalación.
 * - "ready": hay cuentas; se entra con usuario y contraseña.
 */
export type AdminSetupState = "no-db" | "needs-key" | "setup" | "ready";

export async function getAdminSetupState(): Promise<AdminSetupState> {
  if (!db) return "no-db";
  if (!(await needsSetup(db))) return "ready";
  return serverEnv.ADMIN_PASSWORD ? "setup" : "needs-key";
}

/** El panel se puede usar: hay base y, o ya hay cuentas, o está la clave para crear la primera. */
export async function isAdminConfigured(): Promise<boolean> {
  const state = await getAdminSetupState();
  return state === "ready" || state === "setup";
}
