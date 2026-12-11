import { revalidatePath, revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { parseBody } from "next-sanity/webhook";
import { z } from "zod";
import { CONTENT_TAG } from "@/lib/catalog";
import { serverEnv } from "@/lib/env/server";
import { errorResponse, limitByIp } from "@/lib/security/http";

const bodySchema = z.object({
  _type: z.string().max(50),
  slug: z.string().max(200).nullish(),
});

// Webhook de Sanity: cuando se publica contenido, se regeneran las páginas.
export async function POST(request: NextRequest) {
  const limited = limitByIp(request, "revalidate", 30);
  if (limited) return limited;

  const secret = serverEnv.SANITY_REVALIDATE_SECRET;
  if (!secret) return errorResponse(503, "Revalidación no configurada");

  let parsed;
  try {
    // Valida la firma del webhook y espera a que el contenido nuevo esté disponible.
    parsed = await parseBody<unknown>(request, secret, true);
  } catch {
    return errorResponse(400, "Pedido inválido");
  }
  if (!parsed.isValidSignature) return errorResponse(401, "Firma inválida");

  const body = bodySchema.safeParse(parsed.body);
  if (!body.success) return errorResponse(400, "Pedido inválido");

  revalidateTag(CONTENT_TAG, "max");
  revalidatePath("/");
  if (body.data._type === "product" && body.data.slug) {
    revalidatePath(`/producto/${body.data.slug}`);
  } else {
    // La configuración o una categoría afectan a todas las páginas.
    revalidatePath("/", "layout");
  }

  return Response.json({ revalidated: true, type: body.data._type });
}
