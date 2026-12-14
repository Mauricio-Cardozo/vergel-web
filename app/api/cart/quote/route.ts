import { z } from "zod";
import { quoteCart } from "@/lib/cart/quote";
import { cartSchema } from "@/lib/cart/schema";
import { bodyErrorResponse, errorResponse, limitByIp, readJson } from "@/lib/security/http";

const bodySchema = z.object({ lines: cartSchema });

// Recalcula el carrito con los precios y el stock actuales.
export async function POST(request: Request) {
  const limited = limitByIp(request, "cart-quote", 60);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    return bodyErrorResponse(error);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, "Pedido inválido");

  try {
    const quote = await quoteCart(parsed.data.lines);
    return Response.json(quote, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[carrito] error al cotizar:", error instanceof Error ? error.message : "error");
    return errorResponse(500, "No pudimos actualizar el carrito. Probá de nuevo.");
  }
}
