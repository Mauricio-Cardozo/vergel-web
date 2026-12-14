import "server-only";
import { getSiteSettings } from "@/lib/catalog";
import { quoteCart } from "@/lib/cart/quote";
import type { CartQuote } from "@/lib/cart/schema";
import { computeTotals } from "@/lib/checkout/totals";
import { findNeighborhood, type DeliveryArea } from "@/lib/checkout/delivery-area";
import {
  DELIVERY_AREA_FIELDS,
  customerSchemaFor,
  deliveryAreaMessage,
  formatAddress,
  type Customer,
} from "@/lib/checkout/schema";
import type { CheckoutRequest } from "@/lib/checkout/request";
import { requireDb } from "@/lib/db";
import { getErp, withTimeout } from "@/lib/erp";
import { createPreference } from "@/lib/payments/mercadopago";
import { writeStockCache } from "@/lib/stock/cache";
import { releaseStock, reserveStock } from "@/lib/stock/reservations";

/** Minutos que se aparta el stock mientras la persona paga. */
export const RESERVATION_MINUTES = 30;

export type CheckoutErrorCode = "changed" | "out_of_stock" | "unconfirmed" | "shipping" | "delivery_area" | "payment";

export class CheckoutError extends Error {
  constructor(
    public readonly code: CheckoutErrorCode,
    message: string,
    public readonly quote?: CartQuote,
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

class ReservationFailed extends Error {}

/**
 * Revisa la zona de envíos con la configuración que lee el servidor (nunca con la
 * lista que mandó el navegador). Devuelve el barrio tal como figura en la lista.
 */
function checkDeliveryArea(customer: Customer, area: DeliveryArea): string | null {
  if (customer.deliveryMethod !== "DELIVERY") return null;
  const parsed = customerSchemaFor(area).safeParse(customer);
  if (!parsed.success && parsed.error.issues.some((i) => DELIVERY_AREA_FIELDS.includes(i.path[0]))) {
    throw new CheckoutError("delivery_area", deliveryAreaMessage(area));
  }
  return findNeighborhood(area.neighborhoods, customer.deliveryNeighborhood);
}

export async function createOrder({ lines, customer }: CheckoutRequest): Promise<{ orderId: string; redirectUrl: string }> {
  const db = requireDb();

  // 0. Zona de envíos, con la configuración que lee el servidor.
  const settings = await getSiteSettings();
  const deliveryNeighborhood = checkDeliveryArea(customer, {
    name: settings.deliveryArea,
    neighborhoods: settings.deliveryNeighborhoods,
  });

  // 1. Precios y stock recalculados en el servidor.
  const quote = await quoteCart(lines);
  const changed = quote.unavailable.length > 0 || quote.lines.some((l) => l.quantity !== l.requestedQuantity);
  if (changed) throw new CheckoutError("changed", "Cambió la disponibilidad de algunos productos. Revisá el carrito.", quote);
  if (!quote.confirmed) {
    throw new CheckoutError("unconfirmed", "Ahora no podemos confirmar el stock. Probá en unos minutos o pedí por WhatsApp.");
  }

  const totals = computeTotals({
    lines: quote.lines,
    deliveryMethod: customer.deliveryMethod,
    shippingCost: settings.shippingCost,
    freeShippingThreshold: settings.freeShippingThreshold,
  });
  if (!totals.shippingAvailable) {
    throw new CheckoutError("shipping", "El costo de envío se coordina por WhatsApp. Elegí retirar en el local o pedí por WhatsApp.");
  }

  // 2. Stock fresco del sistema de gestión para lo que se compra.
  const wanted = new Set(quote.lines.map((l) => l.sku));
  try {
    const products = await withTimeout(getErp().getProducts(), 8000);
    await writeStockCache(products.filter((p) => wanted.has(p.sku)));
  } catch (error) {
    console.error("[checkout] no se pudo refrescar el stock:", error instanceof Error ? error.message : "error");
    throw new CheckoutError("unconfirmed", "Ahora no podemos confirmar el stock. Probá en unos minutos o pedí por WhatsApp.");
  }

  // 3. Reserva y pedido en una sola transacción: o se aparta todo o nada.
  const reservationExpiresAt = new Date(Date.now() + RESERVATION_MINUTES * 60_000);
  const order = await db
    .$transaction(async (tx) => {
      const missing = await reserveStock(tx, quote.lines);
      if (missing.length > 0) throw new ReservationFailed(missing.join(","));
      return tx.order.create({
        data: {
          customerName: customer.fullName,
          customerPhone: customer.phone,
          deliveryMethod: customer.deliveryMethod,
          deliveryAddress: formatAddress(customer as Customer),
          deliveryNeighborhood,
          deliveryNotes: customer.notes || null,
          subtotal: totals.subtotal,
          shippingCost: totals.shippingCost,
          total: totals.total,
          reservationExpiresAt,
          items: {
            create: quote.lines.map((l) => ({
              sku: l.sku,
              name: l.name,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
              lineTotal: l.lineTotal,
            })),
          },
        },
        select: { id: true, number: true },
      });
    })
    .catch((error: unknown) => {
      if (error instanceof ReservationFailed) {
        throw new CheckoutError("out_of_stock", "Se acaba de agotar algo de tu carrito. Revisalo y probá de nuevo.");
      }
      throw error;
    });

  // 4. Preferencia de pago con los importes guardados. Si falla, se libera la reserva.
  try {
    const preference = await createPreference({
      id: order.id,
      number: order.number,
      shippingCost: totals.shippingCost,
      reservationExpiresAt,
      items: quote.lines.map((l) => ({ sku: l.sku, name: l.name, unitPrice: l.unitPrice, quantity: l.quantity })),
    });
    await db.order.update({ where: { id: order.id }, data: { mpPreferenceId: preference.id } });
    return { orderId: order.id, redirectUrl: preference.initPoint };
  } catch (error) {
    console.error("[checkout] no se pudo crear la preferencia:", error instanceof Error ? error.message : "error");
    await db.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({ where: { id: order.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      if (count === 1) await releaseStock(tx, quote.lines);
    });
    throw new CheckoutError("payment", "No pudimos iniciar el pago. Probá de nuevo en unos minutos.");
  }
}
