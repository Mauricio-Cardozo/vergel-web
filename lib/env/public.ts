import { z } from "zod";

// Variables públicas: Next las incrusta en el bundle del navegador.
// Acá NO va nada secreto. Cada una se lee con su nombre literal para que
// Next pueda reemplazarla en el build.

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

const schema = z.object({
  siteUrl: z.preprocess(emptyToUndefined, z.url().default("http://localhost:3000")),
  sanityProjectId: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^[a-z0-9-]+$/, "projectId inválido").optional(),
  ),
  sanityDataset: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^[a-z0-9_-]+$/).default("production"),
  ),
  sanityApiVersion: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2026-12-10"),
  ),
});

const result = schema.safeParse({
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  sanityProjectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
  sanityDataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
  sanityApiVersion: process.env.NEXT_PUBLIC_SANITY_API_VERSION,
});

if (!result.success) {
  // Solo nombres de campos, nunca valores.
  throw new Error(
    `Variables públicas inválidas: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`,
  );
}

export const publicEnv = {
  ...result.data,
  siteUrl: result.data.siteUrl.replace(/\/$/, ""),
};

export const isSanityConfigured = Boolean(publicEnv.sanityProjectId);
