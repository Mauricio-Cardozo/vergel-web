import "server-only";
import { requireDb } from "@/lib/db";
import { getErp, withTimeout } from "@/lib/erp";
import { consumeStock } from "@/lib/stock/reservations";
import { logSync } from "@/lib/sync-log";

/**
 * Registra en el sistema de gestión la venta de un pedido pagado. Es
 * idempotente: el sistema usa el id del pedido como clave y acá solo se
 * descuenta el stock la primera vez que se guarda erpSaleId.
 */
export async function commitOrderSale(orderId: string): Promise<boolean> {
  const db = requireDb();
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || order.status !== "PAID" || order.erpSaleId) return Boolean(order?.erpSaleId);

  const started = Date.now();
  const erp = getErp();
  try {
    const { saleId } = await withTimeout(
      erp.commitSale({
        orderId: order.id,
        reservationId: order.erpReservationId,
        lines: order.items.map((i) => ({ sku: i.sku, quantity: i.quantity.toNumber(), unitPrice: i.unitPrice.toNumber() })),
        total: order.total.toNumber(),
      }),
      15_000,
    );
    await db.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({ where: { id: order.id, erpSaleId: null }, data: { erpSaleId: saleId } });
      if (count === 1) await consumeStock(tx, order.items);
    });
    await logSync({
      direction: "WEB_TO_ERP",
      status: "OK",
      operation: "commit-sale",
      reference: `pedido ${order.number}`,
      itemsCount: order.items.length,
      durationMs: Date.now() - started,
    });
    return true;
  } catch (error) {
    // El stock sigue apartado; se reintenta en la próxima sincronización.
    await logSync({
      direction: "WEB_TO_ERP",
      status: "ERROR",
      operation: "commit-sale",
      reference: `pedido ${order.number}`,
      message: error instanceof Error ? error.message : "error desconocido",
      durationMs: Date.now() - started,
    });
    return false;
  }
}

/** Reintenta las ventas pagadas que todavía no llegaron al sistema de gestión. */
export async function retryPendingSales(limit = 20): Promise<number> {
  const db = requireDb();
  const pending = await db.order.findMany({
    where: { status: "PAID", erpSaleId: null, paidAt: { lt: new Date(Date.now() - 60_000) } },
    select: { id: true },
    orderBy: { paidAt: "asc" },
    take: limit,
  });
  let done = 0;
  for (const { id } of pending) if (await commitOrderSale(id)) done++;
  return done;
}
