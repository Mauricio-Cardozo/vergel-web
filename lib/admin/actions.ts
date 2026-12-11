"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { serverEnv } from "@/lib/env/server";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { SESSION_COOKIE, SESSION_HOURS, checkPassword, createSessionToken } from "./session";

export interface LoginState {
  error: string | null;
}

const loginSchema = z.object({ password: z.string().min(1).max(200) });

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const password = serverEnv.ADMIN_PASSWORD;
  const secret = serverEnv.ADMIN_SESSION_SECRET;
  if (!password || !secret) return { error: "El panel todavía no está configurado." };

  // 5 intentos cada 15 minutos por IP.
  const limit = rateLimit(`admin-login:${clientIp(await headers())}`, 5, 15 * 60_000);
  if (!limit.ok) return { error: "Demasiados intentos. Probá de nuevo en unos minutos." };

  const parsed = loginSchema.safeParse({ password: formData.get("password") });
  if (!parsed.success || !checkPassword(parsed.data.password, password)) {
    return { error: "Contraseña incorrecta." };
  }

  (await cookies()).set(SESSION_COOKIE, createSessionToken(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: SESSION_HOURS * 3600,
  });
  redirect("/admin");
}

export async function logout(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/admin" });
  redirect("/admin/login");
}
