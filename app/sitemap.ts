import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog";
import { publicEnv } from "@/lib/env/public";
import { LEGAL_PATHS } from "@/lib/legal/content";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products } = await getCatalog();
  return [
    { url: `${publicEnv.siteUrl}/`, changeFrequency: "daily", priority: 1 },
    ...products.map((p) => ({
      url: `${publicEnv.siteUrl}/producto/${p.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...Object.values(LEGAL_PATHS).map((path) => ({
      url: `${publicEnv.siteUrl}${path}`,
      changeFrequency: "monthly" as const,
      priority: 0.3,
    })),
  ];
}
