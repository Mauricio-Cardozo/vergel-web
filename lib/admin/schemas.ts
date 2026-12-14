import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password";

// Validación de los formularios del panel (cuentas y contraseñas).
// Todos los mensajes van en castellano porque se muestran tal cual.

/** Usuario: minúsculas, de 3 a 32, letras sin acentos, números, punto, guion o guion bajo. */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    USERNAME_PATTERN,
    "El usuario va de 3 a 32 caracteres: letras sin acentos, números, punto, guion o guion bajo.",
  );

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Escribí el nombre (al menos 2 letras).")
  .max(60, "El nombre puede tener hasta 60 caracteres.");

const tooLong = `La contraseña puede tener hasta ${PASSWORD_MAX_LENGTH} caracteres.`;

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `La contraseña tiene que tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .max(PASSWORD_MAX_LENGTH, tooLong);

const confirmSchema = z.string().max(PASSWORD_MAX_LENGTH, tooLong);
const SAME_PASSWORD = { error: "Las dos contraseñas no coinciden.", path: ["confirm"] };

export const roleSchema = z.enum(["OWNER", "STAFF"], "Elegí un rol.");

/** Ids de Prisma (cuid). */
export const userIdSchema = z.string().regex(/^c[a-z0-9]{20,32}$/, "Cuenta inválida.");

/** Id de sesión: sha256 en hex. */
export const sessionIdSchema = z.string().regex(/^[0-9a-f]{64}$/, "Sesión inválida.");

// En el login no se muestran estos errores: siempre "Usuario o contraseña incorrectos.".
export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(64),
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export const setupSchema = z
  .object({
    setupKey: z
      .string()
      .min(1, "Falta la clave de instalación.")
      .max(PASSWORD_MAX_LENGTH, "La clave de instalación no es correcta."),
    username: usernameSchema,
    displayName: displayNameSchema,
    password: newPasswordSchema,
    confirm: confirmSchema,
  })
  .refine((d) => d.password === d.confirm, SAME_PASSWORD);

export const createUserSchema = z
  .object({
    username: usernameSchema,
    displayName: displayNameSchema,
    role: roleSchema,
    password: newPasswordSchema,
    confirm: confirmSchema,
  })
  .refine((d) => d.password === d.confirm, SAME_PASSWORD);

export const updateUserSchema = z.object({
  userId: userIdSchema,
  displayName: displayNameSchema,
  role: roleSchema,
});

export const setActiveSchema = z.object({
  userId: userIdSchema,
  active: z.enum(["true", "false"], "Pedido inválido.").transform((v) => v === "true"),
});

export const resetPasswordSchema = z
  .object({
    userId: userIdSchema,
    password: newPasswordSchema,
    confirm: confirmSchema,
  })
  .refine((d) => d.password === d.confirm, SAME_PASSWORD);

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Escribí tu contraseña actual.")
      .max(PASSWORD_MAX_LENGTH, "La contraseña actual no es correcta."),
    password: newPasswordSchema,
    confirm: confirmSchema,
  })
  .refine((d) => d.password === d.confirm, SAME_PASSWORD)
  .refine((d) => d.password !== d.currentPassword, {
    error: "La contraseña nueva tiene que ser distinta de la actual.",
    path: ["password"],
  });

export const closeSessionSchema = z.object({ sessionId: sessionIdSchema });

/** Lee un campo de texto del formulario; lo que falta llega como "" para que zod dé su mensaje. */
export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Primer mensaje de error, para mostrarlo arriba del formulario. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisá los datos del formulario.";
}
