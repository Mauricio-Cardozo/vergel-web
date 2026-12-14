"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import { db } from "@/lib/db";

// Las Server Actions son endpoints públicos: siempre se verifica la sesión y se valida la entrada.
const resolveSchema = z.object({ id: z.cuid() });

/** Marca un pedido de arrepentimiento como resuelto (solo si seguía nuevo). */
export async function resolveRevocation(formData: FormData): Promise<void> {
  await requireAdmin();
  if (!db) return;
  const parsed = resolveSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return;
  await db.revocationRequest.updateMany({
    where: { id: parsed.data.id, status: "NUEVA" },
    data: { status: "RESUELTA", resolvedAt: new Date() },
  });
  revalidatePath("/admin/arrepentimientos");
}
