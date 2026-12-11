import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { serverEnv } from "@/lib/env/server";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export function isAdminConfigured(): boolean {
  return Boolean(serverEnv.ADMIN_PASSWORD && serverEnv.ADMIN_SESSION_SECRET);
}

export async function isAdmin(): Promise<boolean> {
  const secret = serverEnv.ADMIN_SESSION_SECRET;
  if (!secret || !serverEnv.ADMIN_PASSWORD) return false;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, secret);
}

/** Cada página del panel la llama: sin sesión válida, al login. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}
