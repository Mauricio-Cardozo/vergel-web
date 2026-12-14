import { z } from "zod";
import { decimalPlaces, parseArNumber, toFixedText } from "./numbers";

// Validaciones de lo que llega del panel (formularios y parámetros de la URL).

/** Mismo formato de SKU que el carrito y Sanity: si no, el producto no se podría vender. */
export const SKU_PATTERN = /^[A-Za-z0-9._-]{1,40}$/;
export const MAX_PRICE = 10_000_000;
export const MAX_STOCK = 1_000_000;
export const MAX_NAME = 120;
export const UNITS = ["unidad", "kg"] as const;
export type Unit = (typeof UNITS)[number];

export const skuSchema = z
  .string()
  .trim()
  .regex(SKU_PATTERN, "Código inválido: letras, números, punto, guion o guion bajo, hasta 40.");

/** Id de un lote de importación (cuid). */
export const batchIdSchema = z.string().regex(/^c[a-z0-9]{20,32}$/);

export interface AmountRule {
  /** Cómo se nombra en los mensajes: "el precio", "el stock". */
  label: string;
  decimals: number;
  max: number;
  allowZero: boolean;
}

export const PRICE_RULE: AmountRule = { label: "el precio", decimals: 2, max: MAX_PRICE, allowZero: false };
export const LIST_PRICE_RULE: AmountRule = { label: "el precio de lista", decimals: 2, max: MAX_PRICE, allowZero: false };
export const STOCK_RULE: AmountRule = { label: "el stock", decimals: 3, max: MAX_STOCK, allowZero: true };

const thousands = new Intl.NumberFormat("es-AR");

/**
 * Valida un número escrito en el panel ("1.234,50", "1234.5", "1,5") y lo
 * devuelve como texto canónico ("1234.50"). Si no sirve, devuelve el mensaje.
 */
export function checkAmount(raw: string, rule: AmountRule): { value: string } | { error: string } {
  const parsed = parseArNumber(raw);
  if (parsed.status === "empty") return { error: `Completá ${rule.label}.` };
  if (parsed.status === "invalid") return { error: `Escribí ${rule.label} con números, por ejemplo 1.234,50.` };
  const n = parsed.value;
  if (n.negative) return { error: `${capitalize(rule.label)} no puede ser negativo.` };
  if (decimalPlaces(n) > rule.decimals) return { error: `Usá hasta ${rule.decimals} decimales.` };
  const value = toFixedText(n, rule.decimals);
  if (!rule.allowZero && Number(value) <= 0) return { error: `${capitalize(rule.label)} tiene que ser mayor a 0.` };
  if (Number(value) > rule.max) return { error: `${capitalize(rule.label)} no puede pasar de ${thousands.format(rule.max)}.` };
  return { value };
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function amount(rule: AmountRule) {
  return z.string().transform((raw, ctx) => {
    const result = checkAmount(raw, rule);
    if ("error" in result) {
      ctx.addIssue({ code: "custom", message: result.error });
      return z.NEVER;
    }
    return result.value;
  });
}

function optionalAmount(rule: AmountRule) {
  return z.string().transform((raw, ctx): string | null => {
    if (raw.trim() === "") return null;
    const result = checkAmount(raw, rule);
    if ("error" in result) {
      ctx.addIssue({ code: "custom", message: result.error });
      return z.NEVER;
    }
    return result.value;
  });
}

/** Junta espacios repetidos y recorta: así se guarda y se compara un nombre. */
export const cleanName = (s: string) => s.replace(/\s+/g, " ").trim();

export const PRODUCT_FORM_FIELDS = ["sku", "name", "price", "listPrice", "stock", "unit", "active"] as const;
export type ProductFormField = (typeof PRODUCT_FORM_FIELDS)[number];

/** Formulario de edición de un producto en el panel. Los números salen como texto canónico. */
export const productFormSchema = z
  .object({
    sku: skuSchema,
    name: z
      .string()
      .transform(cleanName)
      .pipe(z.string().min(1, "Escribí el nombre.").max(MAX_NAME, `El nombre puede tener hasta ${MAX_NAME} caracteres.`)),
    price: amount(PRICE_RULE),
    listPrice: optionalAmount(LIST_PRICE_RULE),
    stock: amount(STOCK_RULE),
    unit: z.enum(UNITS, { message: "Elegí unidad o kg." }),
    // Casilla: llega "on" si está marcada y no llega si no.
    active: z.string().transform((v) => v === "on"),
  })
  .superRefine((v, ctx) => {
    if (v.listPrice !== null && Number(v.listPrice) <= Number(v.price)) {
      ctx.addIssue({
        code: "custom",
        path: ["listPrice"],
        message: "Para mostrar una oferta, el precio de lista tiene que ser mayor que el precio.",
      });
    }
  });

export type ProductForm = z.output<typeof productFormSchema>;

/** Lee los campos del formulario como texto: lo que falta o no es texto queda vacío. */
export function readFormFields<K extends string>(formData: FormData, fields: readonly K[]): Record<K, string> {
  const values = {} as Record<K, string>;
  for (const field of fields) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value.slice(0, 500) : "";
  }
  return values;
}

/** Filtros del listado de /admin/productos. Lo que no valida se ignora. */
export const PRODUCT_FILTERS = ["sin-precio", "sin-ficha", "inactivos", "reservados"] as const;
export type ProductFilter = (typeof PRODUCT_FILTERS)[number];

export const productListQuerySchema = z.object({
  q: z.string().trim().max(60).optional().catch(undefined),
  filtro: z.enum(PRODUCT_FILTERS).optional().catch(undefined),
});

/** 1 MB: deja margen bajo el límite de 1 MB del cuerpo de las Server Actions. */
export const MAX_IMPORT_BYTES = 1_000_000;

// Los navegadores informan el tipo de un .csv de varias formas (Windows con
// Excel dice application/vnd.ms-excel; a veces no dice nada).
const CSV_TYPES = [
  "",
  "text/csv",
  "text/plain",
  "text/x-csv",
  "application/csv",
  "application/x-csv",
  "application/vnd.ms-excel",
  "text/comma-separated-values",
];

/** Archivo subido para importar: un .csv de hasta 1 MB. El contenido se revisa después. */
export const csvUploadSchema = z
  .instanceof(File, { message: "Elegí un archivo CSV." })
  .refine((f) => f.size > 0, "El archivo está vacío.")
  .refine((f) => f.size <= MAX_IMPORT_BYTES, "El archivo pesa más de 1 MB. Dividilo en partes.")
  .refine(
    (f) => /\.csv$/i.test(f.name) && CSV_TYPES.includes(f.type.toLowerCase()),
    "Tiene que ser un archivo .csv (en Excel: Archivo → Guardar como → CSV UTF-8).",
  );

/** Formulario de "Aplicar cambios". */
export const applyImportSchema = z.object({
  lote: batchIdSchema,
  confirmar: z
    .string()
    .nullable()
    .transform((v) => v === "on"),
});
