import type { NextRequest } from "next/server";
import { z } from "zod";
import { processPayment } from "@/lib/orders/payment";
import { isOnlinePaymentEnabled } from "@/lib/payments/config";
import { verifyWebhookSignature } from "@/lib/payments/mercadopago";
import { errorResponse, limitByIp, readJson } from "@/lib/security/http";

const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,40}$/);

const bodySchema = z.object({
  type: z.string().max(40).optional(),
  action: z.string().max(60).optional(),
  data: z.object({ id: z.union([z.string(), z.number()]).transform(String) }).optional(),
});

// Aviso de Mercado Pago. Responde 200 rápido cuando ya se procesó o no
// interesa, y 500 ante errores pasajeros para que Mercado Pago reintente.
export async function POST(request: NextRequest) {
  const limited = limitByIp(request, "mp-webhook", 120);
  if (limited) return limited;
  if (!isOnlinePaymentEnabled()) return errorResponse(503, "No disponible");

  let raw: unknown;
  try {
    // Aviso firmado de servidor a servidor: no se exige el Content-Type.
    raw = await readJson(request, { anyContentType: true });
  } catch {
    return errorResponse(400, "Pedido inválido");
  }
  const body = bodySchema.safeParse(raw);
  if (!body.success) return errorResponse(400, "Pedido inválido");

  const params = request.nextUrl.searchParams;
  const type = params.get("type") ?? body.data.type;
  const dataId = idSchema.safeParse(params.get("data.id") ?? body.data.data?.id);
  if (!dataId.success) return errorResponse(400, "Pedido inválido");

  // La firma se valida con el id de la URL, que es el que firma Mercado Pago.
  const signature = verifyWebhookSignature(request, params.get("data.id") ?? dataId.data);
  if (!signature.ok) {
    console.warn("[pagos] firma inválida:", signature.reason);
    return errorResponse(401, "Firma inválida");
  }

  if (type !== "payment") return Response.json({ ok: true, ignored: true });

  try {
    const outcome = await processPayment(dataId.data);
    return Response.json({ ok: true, outcome });
  } catch (error) {
    console.error("[pagos] no se pudo procesar el aviso:", error instanceof Error ? error.message : "error");
    return errorResponse(500, "Error al procesar");
  }
}
