import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog";
import { publicEnv } from "@/lib/env/public";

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
  ];
}
