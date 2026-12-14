import { z } from "zod";

// Formulario del Botón de arrepentimiento. Se valida igual en el navegador y en el servidor.
// No se pide registración ni otro trámite (Disposición SSDCyLC 954/2025, art. 1°).

export const REVOCATION_MESSAGE_MAX = 500;
const MAX_ORDER_NUMBER = 2_147_483_647; // tope de un Int en Postgres
const PHONE = /^\+?\d{8,15}$/;
const isEmail = (value: string) => z.email().safeParse(value).success;

// Acepta "125", "#125", "N.º 125" o "Pedido N.º 125": lo que copie la persona de la página del pedido.
const orderNumberSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const clean = value.trim().replace(/^(pedido\s*)?(#|nro\.?|n\.?\s*[º°o]?\.?)?\s*/i, "");
    return clean === "" ? undefined : clean;
  },
  z
    .union([z.number(), z.string().regex(/^\d{1,10}$/, "El número de pedido son solo números, por ejemplo 125")])
    .transform(Number)
    .pipe(
      z
        .number()
        .int("El número de pedido son solo números, por ejemplo 125")
        .min(1, "El número de pedido son solo números, por ejemplo 125")
        .max(MAX_ORDER_NUMBER, "Revisá el número de pedido"),
    )
    .optional(),
);

export const revocationRequestSchema = z.object({
  orderNumber: orderNumberSchema,
  name: z.string().trim().min(2, "Contanos tu nombre y apellido").max(80, "Máximo 80 caracteres"),
  contact: z
    .string()
    .trim()
    .min(1, "Dejanos un teléfono o un correo para contactarte")
    .max(120, "Máximo 120 caracteres")
    .transform((value) => (value.includes("@") ? value : value.replace(/[\s().-]/g, "")))
    .refine((value) => PHONE.test(value) || isEmail(value), "Ingresá un teléfono (solo números) o un correo válido"),
  message: z.string().trim().max(REVOCATION_MESSAGE_MAX, `Máximo ${REVOCATION_MESSAGE_MAX} caracteres`).optional(),
});

export type RevocationInput = z.output<typeof revocationRequestSchema>;
export type RevocationFormValues = z.input<typeof revocationRequestSchema>;

/** Si el contacto es un correo (si no, es un teléfono). */
export const isEmailContact = (contact: string) => contact.includes("@");
