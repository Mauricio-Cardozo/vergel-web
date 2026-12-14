"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { currentActor } from "@/lib/admin/actor";
import { requireAdmin } from "@/lib/admin/auth";
import { getProductContent } from "@/lib/catalog/content";
import { decodeText, detectBinary } from "@/lib/csv/decode";
import { db } from "@/lib/db";
import { isManualErp } from "@/lib/erp";
import { ImportBatchError, applyImportBatch, createImportBatch, type BatchErrorCode } from "@/lib/manual/batches";
import { ImportFileError, buildSummary, diffImport, readImportTable, type CurrentProduct } from "@/lib/manual/import";
import { priceText, stockText } from "@/lib/manual/numbers";
import {
  PRODUCT_FORM_FIELDS,
  applyImportSchema,
  csvUploadSchema,
  productFormSchema,
  readFormFields,
  type ProductFormField,
} from "@/lib/manual/schemas";
import { applyProductPatches } from "@/lib/manual/store";
import { revalidateStorefront } from "@/lib/stock/revalidate";
import { logSync } from "@/lib/sync-log";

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

export interface ImportFormState {
  error: string | null;
}

async function sanitySkus(): Promise<Set<string> | null> {
  try {
    return new Set((await getProductContent()).map((p) => p.sku));
  } catch {
    return null;
  }
}

/**
 * Paso 1 de la importación: valida el archivo, lo compara con lo cargado y
 * guarda el lote. No cambia ningún producto. Después lleva a la vista previa.
 */
export async function previewImport(_prev: ImportFormState, formData: FormData): Promise<ImportFormState> {
  await requireAdmin();
  if (!db) return { error: "Falta configurar la base de datos." };
  const upload = csvUploadSchema.safeParse(formData.get("archivo"));
  if (!upload.success) return { error: upload.error.issues[0]?.message ?? "Archivo inválido." };
  const file = upload.data;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const binary = detectBinary(bytes);
  if (binary === "excel") {
    return { error: "Es un archivo de Excel, no un CSV. Abrilo en Excel y usá Archivo → Guardar como → CSV UTF-8." };
  }
  if (binary) return { error: "El archivo no es un CSV de texto." };
  const { text, encoding } = decodeText(bytes);

  let batchId: string;
  try {
    const table = readImportTable(text);
    const skus = [...new Set(table.rows.map((r) => r.sku))];
    const [rows, sanity] = await Promise.all([db.manualProduct.findMany({ where: { sku: { in: skus } } }), sanitySkus()]);
    const current = new Map<string, CurrentProduct>(
      rows.map((p) => [
        p.sku,
        {
          name: p.name,
          price: priceText(p.price),
          listPrice: p.listPrice === null ? null : priceText(p.listPrice),
          stock: stockText(p.stock),
          unit: p.unit,
        },
      ]),
    );
    const diff = diffImport(table.rows, current, sanity);
    const fileName = file.name.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120);
    const summary = buildSummary({ fileName, encoding }, table, diff);
    batchId = await createImportBatch({ actor: await currentActor(), fileName, ops: diff.ops, summary });
  } catch (error) {
    if (error instanceof ImportFileError) return { error: error.message };
    console.error("[importar] no se pudo preparar la vista previa:", error instanceof Error ? error.message : "error");
    return { error: "No se pudo leer el archivo. Probá de nuevo en un rato." };
  }
  redirect(`/admin/productos/importar?lote=${batchId}`);
}

const BATCH_ERRORS: Record<BatchErrorCode, string> = {
  not_found: "No encontramos esa vista previa. Subí el archivo de nuevo.",
  applied: "Esta importación ya se aplicó.",
  expired: "La vista previa venció (dura 30 minutos). Subí el archivo de nuevo.",
  needs_confirmation: "Hay avisos: marcá la casilla para confirmar que los revisaste.",
};

/** Paso 2: aplica exactamente lo que se mostró en la vista previa, una sola vez. */
export async function applyImport(_prev: ImportFormState, formData: FormData): Promise<ImportFormState> {
  await requireAdmin();
  const parsed = applyImportSchema.safeParse({ lote: formData.get("lote"), confirmar: formData.get("confirmar") });
  if (!parsed.success) return { error: "Pedido inválido. Subí el archivo de nuevo." };
  if (!db) return { error: "Falta configurar la base de datos." };
  const { lote, confirmar } = parsed.data;

  try {
    const result = await applyImportBatch(lote, {
      actor: await currentActor(),
      confirmed: confirmar,
      mirrorStockCache: isManualErp(),
    });
    await logSync({
      direction: "ERP_TO_WEB",
      status: "OK",
      operation: "import-csv",
      reference: `lote ${lote}`,
      itemsCount: result.created + result.updated,
      message: `${result.created} nuevos, ${result.updated} actualizados, ${result.unchanged} sin cambios`,
    });
  } catch (error) {
    if (error instanceof ImportBatchError) return { error: BATCH_ERRORS[error.code] };
    console.error("[importar] no se pudo aplicar el lote:", error instanceof Error ? error.message : "error");
    return { error: "No se pudo aplicar. No se cambió nada: probá de nuevo en un rato." };
  }
  revalidateStorefront();
  redirect(`/admin/productos/importar?lote=${lote}`);
}
