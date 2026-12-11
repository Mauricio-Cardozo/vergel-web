import { createImageUrlBuilder, type SanityImageSource } from "@sanity/image-url";
import { dataset, projectId } from "./client";

const builder = createImageUrlBuilder({ projectId, dataset });

export type { SanityImageSource };

// Convierte la referencia de una imagen de Sanity en una URL del CDN.
export function urlForImage(source: SanityImageSource | null | undefined): string | null {
  if (!source || !projectId) return null;
  return builder.image(source).auto("format").fit("max").url();
}
