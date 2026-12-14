"use server";

import { refresh } from "next/cache";
import { requireDb } from "@/lib/db";
import { rateLimit } from "@/lib/security/rate-limit";
import {
  AdminActionError,
  createAdminUser,
  errorSummary,
  resetAdminPassword,
  revokeAdminSession,
  setAdminUserActive,
  updateAdminUser,
} from "./accounts";
import { requireOwner } from "./auth";
import type { FormState } from "./form-state";
import {
  closeSessionSchema,
  createUserSchema,
  firstIssue,
  formText,
  resetPasswordSchema,
  setActiveSchema,
  updateUserSchema,
} from "./schemas";

// Gestión de cuentas, solo para dueños. Cada acción vuelve a pedir requireOwner():
// que el botón no se muestre no alcanza, porque cualquiera puede mandar el POST.

const fail = (error: string, values?: Record<string, string>): FormState => ({ error, message: null, values });
const done = (message: string, values?: Record<string, string>): FormState => ({ error: null, message, values });

/** 30 cambios por minuto por dueño: de sobra para el uso normal. */
function tooFast(userId: string): FormState | null {
  return rateLimit(`admin-owner:${userId}`, 30, 60_000).ok ? null : fail("Demasiados cambios seguidos, probá en un minuto.");
}

/** Corre el cambio y traduce los errores: los conocidos se muestran, el resto queda en el log. */
async function attempt(what: string, change: () => Promise<unknown>): Promise<string | null> {
  try {
    await change();
    return null;
  } catch (error) {
    if (error instanceof AdminActionError) return error.message;
    console.error(`[admin] no se pudo ${what}:`, errorSummary(error));
    return "No pudimos guardar el cambio. Probá de nuevo en un rato.";
  }
}

export async function createUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireOwner();
  const limited = tooFast(actor.userId);
  if (limited) return limited;

  const raw = {
    username: formText(formData, "username"),
    displayName: formText(formData, "displayName"),
    role: formText(formData, "role"),
    password: formText(formData, "password"),
    confirm: formText(formData, "confirm"),
  };
  const values = { username: raw.username, displayName: raw.displayName, role: raw.role };
  const parsed = createUserSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error), values);

  const error = await attempt("crear el usuario", () => createAdminUser(requireDb(), actor, parsed.data));
  if (error) return fail(error, values);
  refresh();
  return done(`Listo: creaste la cuenta "${parsed.data.username}". Pasale la contraseña en privado.`);
}

export async function updateUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireOwner();
  const limited = tooFast(actor.userId);
  if (limited) return limited;

  const raw = {
    userId: formText(formData, "userId"),
    displayName: formText(formData, "displayName"),
    role: formText(formData, "role"),
  };
  const values = { displayName: raw.displayName, role: raw.role };
  const parsed = updateUserSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error), values);

  const error = await attempt("cambiar el usuario", () => updateAdminUser(requireDb(), actor, parsed.data));
  if (error) return fail(error);
  refresh();
  return done("Listo: guardamos los cambios.", { displayName: parsed.data.displayName, role: parsed.data.role });
}

export async function setUserActive(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireOwner();
  const limited = tooFast(actor.userId);
  if (limited) return limited;

  const parsed = setActiveSchema.safeParse({ userId: formText(formData, "userId"), active: formText(formData, "active") });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const error = await attempt("activar o desactivar el usuario", () => setAdminUserActive(requireDb(), actor, parsed.data));
  if (error) return fail(error);
  refresh();
  return done(parsed.data.active ? "Listo: la cuenta está activa." : "Listo: desactivaste la cuenta y se cerraron sus sesiones.");
}

export async function resetUserPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireOwner();
  const limited = tooFast(actor.userId);
  if (limited) return limited;

  const parsed = resetPasswordSchema.safeParse({
    userId: formText(formData, "userId"),
    password: formText(formData, "password"),
    confirm: formText(formData, "confirm"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const error = await attempt("cambiar la contraseña", () => resetAdminPassword(requireDb(), actor, parsed.data));
  if (error) return fail(error);
  refresh();
  return done("Listo: la contraseña nueva ya sirve y se cerraron sus sesiones. Pasásela en privado.");
}

export async function closeSession(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireOwner();
  const limited = tooFast(actor.userId);
  if (limited) return limited;

  const parsed = closeSessionSchema.safeParse({ sessionId: formText(formData, "sessionId") });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const error = await attempt("cerrar la sesión", () => revokeAdminSession(requireDb(), actor, parsed.data.sessionId));
  if (error) return fail(error);
  refresh();
  return done("Listo: cerraste la sesión.");
}
