import { z } from "zod";
import { NEIGHBORHOOD_MAX_LENGTH, findNeighborhood, type DeliveryArea } from "./delivery-area";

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
    deliveryNeighborhood: z.string().trim().max(NEIGHBORHOOD_MAX_LENGTH).optional(),
    // Para envío tiene que valer exactamente true: la persona confirma que la dirección está en la zona.
    confirmDeliveryArea: z.boolean().optional(),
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
    if (data.confirmDeliveryArea !== true) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmDeliveryArea"],
        message: "Marcá la casilla para confirmar que la dirección está dentro de la zona de envíos",
      });
    }
  });

export type CustomerInput = z.input<typeof customerSchema>;
export type Customer = z.output<typeof customerSchema>;

/** Campos que dependen de la zona de envíos del local. */
export const DELIVERY_AREA_FIELDS: readonly PropertyKey[] = ["confirmDeliveryArea", "deliveryNeighborhood"];

/** Mensaje si el barrio no sirve para la zona; null si está bien o si el local no cargó barrios. */
export function neighborhoodError(
  customer: Pick<Customer, "deliveryMethod" | "deliveryNeighborhood">,
  area: DeliveryArea,
): string | null {
  if (customer.deliveryMethod !== "DELIVERY" || area.neighborhoods.length === 0) return null;
  if (!customer.deliveryNeighborhood) return "Elegí tu barrio";
  return findNeighborhood(area.neighborhoods, customer.deliveryNeighborhood)
    ? null
    : "Por ahora no hacemos envíos a ese barrio. Elegí uno de la lista o retirá en el local.";
}

/**
 * Datos del cliente validados contra la zona de envíos. El navegador la arma con
 * lo que recibió para avisar antes; el servidor, con la configuración que lee él.
 */
export function customerSchemaFor(area: DeliveryArea) {
  return customerSchema.superRefine((data, ctx) => {
    const message = neighborhoodError(data, area);
    if (message) ctx.addIssue({ code: "custom", path: ["deliveryNeighborhood"], message });
  });
}

/** Respuesta para el cliente cuando el envío queda fuera de la zona. */
export function deliveryAreaMessage(area?: DeliveryArea): string {
  if (!area) {
    return "Solo hacemos envíos dentro de la zona indicada. Revisá la dirección o elegí retirar en el local.";
  }
  const scope = area.neighborhoods.length > 0 ? `a los barrios de la lista, dentro de ${area.name}` : `dentro de ${area.name}`;
  return `Solo hacemos envíos ${scope}. Revisá la dirección o elegí retirar en el local.`;
}

export function formatAddress(c: Customer): string | null {
  if (c.deliveryMethod !== "DELIVERY") return null;
  return [`${c.street} ${c.streetNumber}`, c.apartment].filter(Boolean).join(", ");
}
