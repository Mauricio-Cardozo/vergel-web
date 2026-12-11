import "server-only";
import { defineQuery } from "next-sanity";
import contentSeed from "@/data/seed/content.json";
import settingsSeed from "@/data/seed/site-settings.json";
import { isSanityConfigured } from "@/lib/env/public";
import { client } from "@/lib/sanity/client";
import { urlForImage } from "@/lib/sanity/image";
import { categorySchema, sanityProductSchema, siteSettingsSchema } from "./schemas";
import type { Category, ProductContent, ProductImage, SiteSettings } from "./types";

// Tag para revalidar todo el contenido cuando Sanity avisa que algo cambió.
export const CONTENT_TAG = "sanity";
const REVALIDATE_SECONDS = 3600;

const PRODUCTS_QUERY = defineQuery(`*[_type == "product" && hidden != true && defined(sku) && defined(slug.current)] | order(name asc) {
  sku, name, "slug": slug.current, description, presentation, tags, isNew, image, gallery,
  "category": category->{ name, "slug": slug.current, order }
}`);

const CATEGORIES_QUERY = defineQuery(`*[_type == "category" && defined(slug.current)] | order(order asc, name asc) {
  name, "slug": slug.current, order
}`);

const SETTINGS_QUERY = defineQuery(`*[_id == "siteSettings"][0]`);

// La semilla de desarrollo nunca se usa en el sitio de producción.
const useSeed = !isSanityConfigured && process.env.VERCEL_ENV !== "production";

async function fetchSanity<T>(query: string): Promise<T | null> {
  if (!client) return null;
  return client.fetch<T>(query, {}, { next: { revalidate: REVALIDATE_SECONDS, tags: [CONTENT_TAG] } });
}

function toImage(source: unknown, fallbackAlt: string): ProductImage | null {
  const parsed = sanityProductSchema.shape.image.safeParse(source);
  if (!parsed.success || !parsed.data) return null;
  const url = urlForImage(parsed.data);
  return url ? { url, alt: parsed.data.alt || fallbackAlt } : null;
}

export async function getProductContent(): Promise<ProductContent[]> {
  if (useSeed) {
    const categories = new Map(contentSeed.categories.map((c) => [c.slug, c]));
    return contentSeed.products.map((p) => ({
      sku: p.sku,
      slug: p.slug,
      name: p.name,
      description: p.description,
      category: categories.get(p.category) ?? null,
      tags: p.tags,
      image: { url: p.image, alt: p.name },
      gallery: [],
      presentation: p.presentation,
      isNew: p.isNew,
    }));
  }

  const raw = await fetchSanity<unknown[]>(PRODUCTS_QUERY);
  if (!Array.isArray(raw)) return [];

  const products: ProductContent[] = [];
  for (const item of raw) {
    const parsed = sanityProductSchema.safeParse(item);
    if (!parsed.success) {
      console.warn("[catalogo] producto de Sanity descartado por datos inválidos");
      continue;
    }
    const p = parsed.data;
    products.push({
      sku: p.sku,
      slug: p.slug,
      name: p.name,
      description: p.description ?? "",
      category: p.category ?? null,
      tags: p.tags,
      image: toImage(p.image, p.name),
      gallery: p.gallery.map((g) => toImage(g, p.name)).filter((g): g is ProductImage => g !== null),
      presentation: p.presentation,
      isNew: p.isNew,
    });
  }
  return products;
}

export async function getCategories(): Promise<Category[]> {
  if (useSeed) return contentSeed.categories;
  const raw = await fetchSanity<unknown[]>(CATEGORIES_QUERY);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) => {
    const parsed = categorySchema.safeParse(c);
    return parsed.success ? [parsed.data] : [];
  });
}

const EMPTY_SETTINGS: SiteSettings = siteSettingsSchema.parse({ businessName: "Vergel" });

export async function getSiteSettings(): Promise<SiteSettings> {
  if (useSeed) return siteSettingsSchema.parse(settingsSeed);
  try {
    const raw = await fetchSanity<unknown>(SETTINGS_QUERY);
    const parsed = siteSettingsSchema.safeParse(raw ?? {});
    return parsed.success ? parsed.data : EMPTY_SETTINGS;
  } catch (error) {
    console.error("[configuracion] no se pudo leer Sanity:", error instanceof Error ? error.message : "error");
    return EMPTY_SETTINGS;
  }
}
