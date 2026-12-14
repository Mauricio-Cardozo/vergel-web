import "server-only";
import { revalidatePath } from "next/cache";

/** El catálogo y las fichas se regeneran en la próxima visita, igual que después de sincronizar. */
export function revalidateStorefront(): void {
  revalidatePath("/");
  revalidatePath("/producto/[slug]", "page");
}
