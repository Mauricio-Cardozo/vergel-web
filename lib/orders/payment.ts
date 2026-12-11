import "server-only";
import { toCents } from "@/lib/checkout/totals";
import { requireDb } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { getPayment } from "@/lib/payments/mercadopago";
import { forceReserveStock, reserveStock } from "@/lib/stock/reservations";
import { logSync } from "@/lib/sync-log";
import { commitOrderSale } from "./sale";

export type PaymentOutcome = "paid" | "duplicate" | "recorded" | "ignored" | "mismatch";

const PROVIDER = "mercadopago";

/**
 * Procesa un aviso de pago: consulta el pago a la API de Mercado Pago, y si
 * está aprobado y el importe coincide, marca el pedido como pagado. Cada
 * combinación pago + estado se procesa una sola vez (ProcessedWebhook).
 */
export async function processPayment(paymentId: string): Promise<PaymentOutcome> {
  const db = requireDb();
  const payment = await getPayment(paymentId);
  const webhookId = `${PROVIDER}:${payment.id}:${payment.status}`;

  if (await db.processedWebhook.findUnique({ where: { id: webhookId } })) return "duplicate";

  const record = (tx: Prisma.TransactionClient) =>
    tx.processedWebhook.create({
      data: { id: webhookId, provider: PROVIDER, resourceId: payment.id, status: payment.status },
    });

  let outcome: PaymentOutcome;
  let orderNumber: number | null = null;
  // Los avisos para el panel se guardan después de cerrar la transacción,
  // para no ocupar otra conexión mientras esta tiene filas bloqueadas.
  const alerts: { operation: string; message: string }[] = [];
  try {
    outcome = await db.$transaction(async (tx): Promise<PaymentOutcome> => {
      const order = payment.externalReference
        ? await tx.order.findUnique({ where: { id: payment.externalReference }, include: { items: true } })
        : null;
      if (!order) {
        await record(tx);
        return "ignored";
      }
      orderNumber = order.number;

      if (payment.status !== "approved") {
        if (order.status === "PAID" && (payment.status === "refunded" || payment.status === "charged_back")) {
          alerts.push({ operation: "payment-reversed", message: `Pago ${payment.status}: revisar el pedido y la venta en el sistema` });
        }
        await record(tx);
        return "recorded";
      }

      const amountOk =
        payment.currency === "ARS" &&
        payment.amount !== null &&
        toCents(payment.amount) === toCents(order.total.toNumber());
      if (!amountOk) {
        alerts.push({ operation: "payment-mismatch", message: "El importe o la moneda del pago no coinciden con el pedido" });
        await record(tx);
        return "mismatch";
      }

      if (order.status === "PAID") {
        await record(tx);
        return "duplicate";
      }

      // Pago aprobado después de vencer la reserva: se vuelve a apartar el stock.
      if (order.status === "EXPIRED" || order.status === "CANCELLED") {
        const missing = await reserveStock(tx, order.items);
        if (missing.length > 0) {
          await forceReserveStock(
            tx,
            order.items.filter((i) => missing.includes(i.sku)),
          );
          alerts.push({ operation: "late-payment", message: `Pago aprobado después de vencer y sin stock de: ${missing.join(", ")}` });
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: { status: "PAID", mpPaymentId: payment.id, paidAt: new Date() },
      });
      await record(tx);
      return "paid";
    });
  } catch (error) {
    // Otro aviso igual se procesó en paralelo y ganó la carrera.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "duplicate";
    throw error;
  }

  for (const alert of alerts) {
    await logSync({
      direction: "WEB_TO_ERP",
      status: "ERROR",
      operation: alert.operation,
      reference: `pedido ${orderNumber}`,
      message: alert.message,
    });
  }

  if (outcome === "paid") {
    console.info("[pagos] pedido pagado", orderNumber);
    await commitOrderSale(payment.externalReference!);
  }
  return outcome;
}
