import { z } from "zod";
import { DEFAULT_DELIVERY_AREA, cleanNeighborhoods } from "@/lib/checkout/delivery-area";
import { formatCuit } from "@/lib/legal/cuit";

// Validación de lo que devuelve Sanity: si alguien carga algo raro en el
// Studio, se descarta ese documento en lugar de romper la página.

const nullableString = z.string().nullish().transform((v) => v ?? null);
// Para los datos legales: vacío o con solo espacios cuenta como "a completar".
const legalText = z.string().nullish().catch(null).transform((v) => v?.trim() || null);

export const sanityImageSchema = z
  .object({
    asset: z.object({ _ref: z.string() }),
    alt: z.string().nullish(),
    hotspot: z.object({ x: z.number(), y: z.number(), height: z.number(), width: z.number() }).partial().nullish(),
    crop: z.object({ top: z.number(), bottom: z.number(), left: z.number(), right: z.number() }).partial().nullish(),
  })
  .passthrough();

export const categorySchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  order: z.number().nullish().transform((v) => v ?? 100),
});

export const sanityProductSchema = z.object({
  sku: z.string().regex(/^[A-Za-z0-9._-]{1,40}$/),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: nullableString,
  presentation: nullableString,
  tags: z.array(z.string()).nullish().transform((v) => v ?? []),
  isNew: z.boolean().nullish().transform((v) => v ?? false),
  image: sanityImageSchema.nullish(),
  gallery: z.array(sanityImageSchema).nullish().transform((v) => v ?? []),
  category: categorySchema.nullish(),
});

export const siteSettingsSchema = z.object({
  businessName: z.string().min(1).catch("Vergel"),
  address: nullableString,
  addressReference: nullableString,
  city: nullableString,
  whatsapp: z.string().regex(/^\d{10,15}$/).nullish().catch(null).transform((v) => v ?? null),
  email: z.email().nullish().catch(null).transform((v) => v ?? null),
  instagram: z.string().regex(/^[A-Za-z0-9._]{1,30}$/).nullish().catch(null).transform((v) => v ?? null),
  legalName: legalText,
  // Un CUIT inválido se trata como faltante: mejor "a completar" que un número mal tipeado.
  cuit: z.string().nullish().catch(null).transform((v) => (v ? formatCuit(v) : null)),
  taxCondition: legalText,
  legalAddress: legalText,
  openingHours: z
    .array(z.object({ days: z.string(), hours: z.string(), note: nullableString }))
    .nullish()
    .transform((v) => v ?? []),
  // Campo viejo: queda solo como respaldo de deliveryArea para documentos ya cargados.
  shippingZone: nullableString,
  deliveryArea: nullableString,
  // Si alguien carga algo raro, se descarta ese barrio y no toda la configuración.
  deliveryNeighborhoods: z
    .array(z.unknown())
    .nullish()
    .catch(null)
    .transform((v) => cleanNeighborhoods(v ?? [])),
  shippingCost: z.number().min(0).nullish().transform((v) => v ?? null),
  freeShippingThreshold: z.number().min(0).nullish().transform((v) => v ?? null),
  heroTitle: z.string().min(1).nullish().transform((v) => v ?? "Hola, vecindario"),
  heroSubtitle: nullableString,
  banners: z
    .array(z.object({ title: z.string(), text: nullableString, active: z.boolean().nullish() }))
    .nullish()
    .transform((v) => (v ?? []).filter((b) => b.active !== false).map(({ title, text }) => ({ title, text }))),
}).transform(({ shippingZone, deliveryArea, ...settings }) => ({
  ...settings,
  deliveryArea: deliveryArea?.trim() || shippingZone?.trim() || DEFAULT_DELIVERY_AREA,
}));
