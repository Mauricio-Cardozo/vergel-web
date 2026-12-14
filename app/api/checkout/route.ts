import { checkoutRequestSchema } from "@/lib/checkout/request";
import { DELIVERY_AREA_FIELDS, deliveryAreaMessage } from "@/lib/checkout/schema";
import { CheckoutError, createOrder } from "@/lib/orders/create";
import { isOnlinePaymentEnabled } from "@/lib/payments/config";
import { errorResponse, limitByIp, readJson } from "@/lib/security/http";

const STATUS: Record<CheckoutError["code"], number> = {
  changed: 409,
  out_of_stock: 409,
  unconfirmed: 503,
  shipping: 422,
  delivery_area: 422,
  payment: 502,
};

export async function POST(request: Request) {
  const limited = limitByIp(request, "checkout", 10);
  if (limited) return limited;
  if (!isOnlinePaymentEnabled()) return errorResponse(503, "El pago online todavía no está disponible.");

  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return errorResponse(400, "Pedido inválido");
  }
  const parsed = checkoutRequestSchema.safeParse(body);
  if (!parsed.success) {
    // Si lo único que falla es la zona de envíos, se explica en lugar de un error genérico.
    const onlyArea = parsed.error.issues.every((i) => i.path[0] === "customer" && DELIVERY_AREA_FIELDS.includes(i.path[1]));
    if (onlyArea) return Response.json({ error: deliveryAreaMessage(), code: "delivery_area" }, { status: 422 });
    return errorResponse(400, "Revisá los datos del pedido.");
  }

  try {
    const result = await createOrder(parsed.data);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return Response.json({ error: error.message, code: error.code, quote: error.quote }, { status: STATUS[error.code] });
    }
    console.error("[checkout] error inesperado:", error instanceof Error ? error.message : "error");
    return errorResponse(500, "No pudimos crear el pedido. Probá de nuevo en unos minutos.");
  }
}
