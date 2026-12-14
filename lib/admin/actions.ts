"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { userAgentFromString } from "next/server";
import { db } from "@/lib/db";
import { serverEnv } from "@/lib/env/server";
import { checkRateLimit, clientIp, rateLimit } from "@/lib/security/rate-limit";
import {
  AdminActionError,
  authenticate,
  changeOwnPassword,
  endSession,
  errorSummary,
  setupFirstOwner,
  type LoginResult,
} from "./accounts";
import { requireSession } from "./auth";
import type { FormState } from "./form-state";
import { secretsMatch } from "./password";
import { changePasswordSchema, firstIssue, formText, loginSchema, setupSchema } from "./schemas";
import { SESSION_COOKIE, sessionCookieOptions } from "./session";

// Entrar, salir, crear la primera cuenta y cambiar la contraseña propia.
// Son endpoints públicos (POST): cada una valida todo por su cuenta.

const BAD_LOGIN = "Usuario o contraseña incorrectos.";
const TOO_MANY = "Demasiados intentos, probá en unos minutos.";
const NOT_CONFIGURED = "El panel todavía no está configurado.";
const TRY_LATER = "No pudimos completar el pedido. Probá de nuevo en un rato.";
const LIMIT_WINDOW_MS = 15 * 60_000;

const fail = (error: string, values?: Record<string, string>): FormState => ({ error, message: null, values });

/** "Chrome en Android": alcanza para reconocer la sesión, sin IP ni el user agent entero. */
function userAgentLabel(requestHeaders: Headers): string | null {
  const ua = requestHeaders.get("user-agent");
  if (!ua) return null;
  const { browser, os } = userAgentFromString(ua.slice(0, 512));
  if (!browser.name && !os.name) return "Navegador desconocido";
  return `${browser.name ?? "Navegador"} en ${os.name ?? "sistema desconocido"}`;
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!db) return fail(NOT_CONFIGURED);
  const requestHeaders = await headers();
  // 5 intentos cada 15 minutos por IP (en memoria de cada instancia).
  if (!(await checkRateLimit({ scope: "admin-login", ip: clientIp(requestHeaders), limit: 5, windowMs: LIMIT_WINDOW_MS })).ok) return fail(TOO_MANY);

  const parsed = loginSchema.safeParse({
    username: formText(formData, "username"),
    password: formText(formData, "password"),
  });
  if (!parsed.success) return fail(BAD_LOGIN);
  const values = { username: parsed.data.username };

  let result: LoginResult;
  try {
    result = await authenticate(db, { ...parsed.data, userAgent: userAgentLabel(requestHeaders) });
  } catch (error) {
    console.error("[admin] falló el login:", errorSummary(error));
    return fail(TRY_LATER, values);
  }
  if (!result.ok) return fail(result.reason === "locked" ? TOO_MANY : BAD_LOGIN, values);

  (await cookies()).set(SESSION_COOKIE, result.token, sessionCookieOptions());
  redirect("/admin");
}

/** Crea la primera cuenta (dueño) con la clave de instalación. Con alguna cuenta creada, no hace nada. */
export async function setupFirstAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const setupKey = serverEnv.ADMIN_PASSWORD;
  if (!db || !setupKey) return fail(NOT_CONFIGURED);
  const requestHeaders = await headers();
  if (!(await checkRateLimit({ scope: "admin-setup", ip: clientIp(requestHeaders), limit: 5, windowMs: LIMIT_WINDOW_MS })).ok) return fail(TOO_MANY);

  const raw = {
    setupKey: formText(formData, "setupKey"),
    username: formText(formData, "username"),
    displayName: formText(formData, "displayName"),
    password: formText(formData, "password"),
    confirm: formText(formData, "confirm"),
  };
  const values = { username: raw.username, displayName: raw.displayName };
  const parsed = setupSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error), values);
  if (!secretsMatch(parsed.data.setupKey, setupKey)) return fail("La clave de instalación no es correcta.", values);

  let result: Awaited<ReturnType<typeof setupFirstOwner>>;
  try {
    result = await setupFirstOwner(db, {
      username: parsed.data.username,
      displayName: parsed.data.displayName,
      password: parsed.data.password,
      userAgent: userAgentLabel(requestHeaders),
    });
  } catch (error) {
    console.error("[admin] falló la creación de la primera cuenta:", errorSummary(error));
    return fail(TRY_LATER, values);
  }
  if (!result.ok) return fail("Ya hay una cuenta creada: entrá con tu usuario y contraseña.");

  (await cookies()).set(SESSION_COOKIE, result.token, sessionCookieOptions());
  redirect("/admin");
}

/** Cierra la sesión en la base (la cookie deja de servir aunque alguien la haya copiado). */
export async function logout(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (db && token) {
    try {
      await endSession(db, token);
    } catch (error) {
      console.error("[admin] no se pudo cerrar la sesión en la base:", errorSummary(error));
    }
  }
  store.delete({ name: SESSION_COOKIE, path: "/admin" });
  redirect("/admin/login");
}

/** Cambiar la contraseña propia: pide la actual y cierra las otras sesiones. */
export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  // requireSession() es requireAdmin() más el id de la sesión que se queda abierta.
  const current = await requireSession();
  if (!db) return fail(NOT_CONFIGURED);
  if (!rateLimit(`admin-password:${current.identity.userId}`, 5, LIMIT_WINDOW_MS).ok) return fail(TOO_MANY);

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formText(formData, "currentPassword"),
    password: formText(formData, "password"),
    confirm: formText(formData, "confirm"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const result = await changeOwnPassword(db, current, {
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.password,
    });
    if (result === "wrong_password") return fail("La contraseña actual no es correcta.");
  } catch (error) {
    if (error instanceof AdminActionError) return fail(error.message);
    console.error("[admin] no se pudo cambiar la contraseña:", errorSummary(error));
    return fail(TRY_LATER);
  }
  return { error: null, message: "Listo: cambiaste tu contraseña. Se cerraron tus otras sesiones." };
}
