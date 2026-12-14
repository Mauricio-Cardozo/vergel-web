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
import type { Prisma } from "@/lib/generated/prisma/client";
import { createPreference } from "@/lib/payments/mercadopago";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { writeStockCache } from "@/lib/stock/cache";
import { releaseStock, reserveStock } from "@/lib/stock/reservations";

/** Minutos que se aparta el stock mientras la persona paga. */
export const RESERVATION_MINUTES = 30;

// Freno al acaparamiento: cada pedido impago aparta stock hasta que vence, así
// que un bot que crea pedidos sin pagar podría dejar la tienda sin stock.
/** Pedidos impagos y vigentes que puede tener a la vez un mismo teléfono. */
export const MAX_PENDING_ORDERS_PER_PHONE = 2;
/** Pedidos que se pueden crear por hora desde una misma IP (límite compartido en la base). */
export const MAX_ORDERS_PER_IP_PER_HOUR = 5;

export type CheckoutErrorCode =
  | "changed"
  | "out_of_stock"
  | "unconfirmed"
  | "shipping"
  | "delivery_area"
  | "payment"
  | "too_many_orders";

export class CheckoutError extends Error {
  constructor(
    public readonly code: CheckoutErrorCode,
    message: string,
    public readonly quote?: CartQuote,
    /** Segundos sugeridos antes de reintentar (cabecera Retry-After). */
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

class ReservationFailed extends Error {}

/**
 * Clave del teléfono para contar sus pedidos: solo dígitos y los últimos 10
 * (código de área y número en Argentina), así "+54 9 379 401-0000", "0379 4010000"
 * y "3794010000" cuentan como el mismo.
 */
export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

type QueryClient = Pick<Prisma.TransactionClient, "$queryRaw">;

/** Corta si el teléfono ya tiene el máximo de pedidos impagos que todavía apartan stock. */
async function assertPendingBelowLimit(client: QueryClient, phone: string, now: Date): Promise<void> {
  // La normalización en SQL es la misma que phoneKey().
  const [row] = await client.$queryRaw<{ count: number; nextExpiry: Date | null }[]>`
    SELECT count(*)::int AS "count", min("reservationExpiresAt") AS "nextExpiry"
    FROM "Order"
    WHERE "status" = 'PENDING'
      AND "reservationExpiresAt" > ${now}
      AND right(regexp_replace("customerPhone", '[^0-9]', '', 'g'), 10) = ${phone}`;
  if (!row || Number(row.count) < MAX_PENDING_ORDERS_PER_PHONE) return;
  const msLeft = row.nextExpiry ? new Date(row.nextExpiry).getTime() - now.getTime() : RESERVATION_MINUTES * 60_000;
  throw new CheckoutError(
    "too_many_orders",
    "Ya tenés pedidos esperando el pago. Terminá de pagar alguno o esperá a que venza (hasta 30 minutos) para hacer uno nuevo.",
    undefined,
    Math.max(1, Math.ceil(msLeft / 1000)),
  );
}

/**
 * Dentro de la transacción del pedido: toma el turno del teléfono y vuelve a
 * contar. Si llegan dos pedidos juntos del mismo teléfono, el segundo espera
 * acá a que termine el primero y lo cuenta.
 */
export async function guardPendingOrders(tx: Prisma.TransactionClient, phone: string, now = new Date()): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(7301, hashtext(${phone}))`;
  await assertPendingBelowLimit(tx, phone, now);
}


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

export async function createOrder(
  { lines, customer }: CheckoutRequest,
  { ip }: { ip?: string } = {},
): Promise<{ orderId: string; redirectUrl: string }> {
  const db = requireDb();
  const phone = phoneKey(customer.phone);

  // 0. Si el teléfono ya tiene pedidos impagos de sobra, se corta antes de consultar nada.
  await assertPendingBelowLimit(db, phone, new Date());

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

  // 3. Pedidos por hora desde la misma IP (la IP no se guarda: el límite usa un HMAC).
  if (ip) {
    const limit = await checkRateLimit({ scope: "order-hour", ip, limit: MAX_ORDERS_PER_IP_PER_HOUR, windowMs: 60 * 60_000 });
    if (!limit.ok) {
      throw new CheckoutError(
        "too_many_orders",
        "Recibimos muchos pedidos desde tu conexión. Probá de nuevo más tarde o pedí por WhatsApp.",
        undefined,
        limit.retryAfterSeconds,
      );
    }
  }

  // 4. Reserva y pedido en una sola transacción: o se aparta todo o nada.
  const reservationExpiresAt = new Date(Date.now() + RESERVATION_MINUTES * 60_000);
  const order = await db
    .$transaction(async (tx) => {
      await guardPendingOrders(tx, phone);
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

  // 5. Preferencia de pago con los importes guardados. Si falla, se libera la reserva.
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
