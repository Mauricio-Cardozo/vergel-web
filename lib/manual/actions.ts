"use server";

import { z } from "zod";
import { currentActor } from "@/lib/admin/actor";
import { requireAdmin } from "@/lib/admin/auth";
import { db } from "@/lib/db";
import { isManualErp } from "@/lib/erp";
import { PRODUCT_FORM_FIELDS, productFormSchema, readFormFields, type ProductFormField } from "@/lib/manual/schemas";
import { applyProductPatches } from "@/lib/manual/store";
import { revalidateStorefront } from "@/lib/stock/revalidate";

// Acciones del panel de precios y stock. Son endpoints públicos: cada una
// pide la sesión de admin antes de hacer nada y valida todo con zod.

export type SaveProductState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | {
      status: "error";
      message: string;
      fieldErrors?: Partial<Record<ProductFormField, string>>;
      /** Lo que escribió la persona, para no borrárselo si algo falla. */
      values?: Record<ProductFormField, string>;
    };

function firstErrors(fieldErrors: Partial<Record<string, string[]>>): Partial<Record<ProductFormField, string>> {
  const result: Partial<Record<ProductFormField, string>> = {};
  for (const field of PRODUCT_FORM_FIELDS) {
    const message = fieldErrors[field]?.[0];
    if (message) result[field] = message;
  }
  return result;
}

export async function saveProduct(_prev: SaveProductState, formData: FormData): Promise<SaveProductState> {
  await requireAdmin();
  const values = readFormFields(formData, PRODUCT_FORM_FIELDS);
  const parsed = productFormSchema.safeParse(values);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return { status: "error", message: "Revisá los campos marcados.", fieldErrors: firstErrors(fieldErrors), values };
  }
  if (!db) return { status: "error", message: "Falta configurar la base de datos.", values };

  const form = parsed.data;
  const actor = await currentActor();
  const manual = isManualErp();
  let changes: number;
  try {
    ({ changes } = await db.$transaction(
      (tx) =>
        applyProductPatches(
          tx,
          [
            {
              sku: form.sku,
              name: form.name,
              price: form.price,
              listPrice: form.listPrice,
              stock: form.stock,
              unit: form.unit,
              active: form.active,
            },
          ],
          { source: "panel", actor, mirrorStockCache: manual },
        ),
      { timeout: 15_000 },
    ));
  } catch (error) {
    console.error("[productos] no se pudo guardar un producto:", error instanceof Error ? error.message : "error");
    return { status: "error", message: "No se pudo guardar. Probá de nuevo en un rato.", values };
  }

  revalidateStorefront();
  if (changes === 0) return { status: "saved", message: "No había cambios para guardar." };
  return {
    status: "saved",
    message: manual ? "Guardado. La tienda ya muestra los datos nuevos." : "Guardado. Ojo: la tienda usa datos simulados (ERP_MODE=fake).",
  };
}
