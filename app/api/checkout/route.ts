import { checkoutRequestSchema } from "@/lib/checkout/request";
import { DELIVERY_AREA_FIELDS, deliveryAreaMessage } from "@/lib/checkout/schema";
import { CheckoutError, createOrder } from "@/lib/orders/create";
import { isOnlinePaymentEnabled } from "@/lib/payments/config";
import { clientIp } from "@/lib/security/client-ip";
import { bodyErrorResponse, errorResponse, limitByIpShared, readJson, rejectCrossSite } from "@/lib/security/http";
import type { RateLimitRule } from "@/lib/security/rate-limit";

const STATUS: Record<CheckoutError["code"], number> = {
  changed: 409,
  out_of_stock: 409,
  unconfirmed: 503,
  shipping: 422,
  delivery_area: 422,
  payment: 502,
  too_many_orders: 429,
};

// Intentos por IP, compartidos entre instancias. Una persona hace 1 a 3 intentos
// por compra (si cambia el stock, corrige y reintenta): 10 por minuto le dan
// margen y frenan ráfagas; 30 por hora alcanzan para varias compras seguidas.
const CHECKOUT_LIMITS: RateLimitRule[] = [
  { scope: "checkout-minute", limit: 10, windowMs: 60_000 },
  { scope: "checkout-hour", limit: 30, windowMs: 60 * 60_000 },
];

export async function POST(request: Request) {
  // Otro sitio no puede crear pedidos (y apartar stock) desde el navegador de un visitante.
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const limited = await limitByIpShared(request, CHECKOUT_LIMITS);
  if (limited) return limited;
  if (!isOnlinePaymentEnabled()) return errorResponse(503, "El pago online todavía no está disponible.");

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    return bodyErrorResponse(error);
  }
  const parsed = checkoutRequestSchema.safeParse(body);
  if (!parsed.success) {
    // Si lo único que falla es la zona de envíos, se explica en lugar de un error genérico.
    const onlyArea = parsed.error.issues.every((i) => i.path[0] === "customer" && DELIVERY_AREA_FIELDS.includes(i.path[1]));
    if (onlyArea) return Response.json({ error: deliveryAreaMessage(), code: "delivery_area" }, { status: 422 });
    return errorResponse(400, "Revisá los datos del pedido.");
  }

  try {
    const result = await createOrder(parsed.data, { ip: clientIp(request.headers) });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CheckoutError) {
      const headers: Record<string, string> = {};
      if (error.retryAfterSeconds) headers["Retry-After"] = String(error.retryAfterSeconds);
      return Response.json(
        { error: error.message, code: error.code, quote: error.quote },
        { status: STATUS[error.code], headers },
      );
    }
    console.error("[checkout] error inesperado:", error instanceof Error ? error.message : "error");
    return errorResponse(500, "No pudimos crear el pedido. Probá de nuevo en unos minutos.");
  }
}
