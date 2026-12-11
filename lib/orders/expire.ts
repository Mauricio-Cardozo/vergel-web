import "server-only";
import { requireDb } from "@/lib/db";
import { releaseStock } from "@/lib/stock/reservations";
import { logSync } from "@/lib/sync-log";

/** Margen después del vencimiento para que lleguen los webhooks en camino. */
const GRACE_MS = 10 * 60_000;

/** Vence los pedidos sin pagar y devuelve su stock. */
export async function expireStaleOrders(now = new Date(), limit = 100): Promise<number> {
  const db = requireDb();
  const stale = await db.order.findMany({
    where: { status: "PENDING", reservationExpiresAt: { lt: new Date(now.getTime() - GRACE_MS) } },
    select: { id: true },
    take: limit,
  });

  let expired = 0;
  for (const { id } of stale) {
    await db.$transaction(async (tx) => {
      // Condicional: si justo entró el pago, el pedido ya no está PENDING y no se toca.
      const { count } = await tx.order.updateMany({ where: { id, status: "PENDING" }, data: { status: "EXPIRED" } });
      if (count !== 1) return;
      const items = await tx.orderItem.findMany({ where: { orderId: id }, select: { sku: true, quantity: true } });
      await releaseStock(tx, items);
      expired++;
    });
  }

  if (expired > 0) {
    await logSync({ direction: "WEB_TO_ERP", status: "OK", operation: "expire-orders", itemsCount: expired });
  }
  return expired;
}
