import { z } from "zod";

// Datos del cliente para el pedido. Se valida igual en el navegador y en el servidor.
const text = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `Máximo ${max} caracteres`);

export const customerSchema = z
  .object({
    fullName: text(2, 80, "Contanos tu nombre y apellido"),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s()-]/g, ""))
      .pipe(z.string().regex(/^\+?\d{8,15}$/, "Ingresá un teléfono válido, solo números")),
    deliveryMethod: z.enum(["PICKUP", "DELIVERY"]),
    street: z.string().trim().max(80).optional(),
    streetNumber: z.string().trim().max(10).optional(),
    apartment: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(200, "Máximo 200 caracteres").optional(),
  })
  .superRefine((data, ctx) => {
    if (data.deliveryMethod !== "DELIVERY") return;
    if (!data.street || data.street.length < 2) {
      ctx.addIssue({ code: "custom", path: ["street"], message: "Falta la calle" });
    }
    if (!data.streetNumber) {
      ctx.addIssue({ code: "custom", path: ["streetNumber"], message: "Falta la altura" });
    }
  });

export type CustomerInput = z.input<typeof customerSchema>;
export type Customer = z.output<typeof customerSchema>;

export function formatAddress(c: Customer): string | null {
  if (c.deliveryMethod !== "DELIVERY") return null;
  return [`${c.street} ${c.streetNumber}`, c.apartment].filter(Boolean).join(", ");
}
