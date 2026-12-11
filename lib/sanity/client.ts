import { createClient, type SanityClient } from "next-sanity";
import { publicEnv, isSanityConfigured } from "@/lib/env/public";

export const projectId = publicEnv.sanityProjectId ?? "";
export const dataset = publicEnv.sanityDataset;
export const apiVersion = publicEnv.sanityApiVersion;

// Sin projectId no se crea el cliente: así el build y la CI funcionan sin
// credenciales y el sitio muestra su estado vacío en lugar de romperse.
export const client: SanityClient | null = isSanityConfigured
  ? createClient({ projectId, dataset, apiVersion, useCdn: true, perspective: "published" })
  : null;
