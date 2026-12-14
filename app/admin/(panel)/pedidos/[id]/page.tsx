import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { STATUS_CLASS, STATUS_LABEL, formatDate } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { formatPrice, whatsappUrl } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!db || !/^c[a-z0-9]{20,32}$/.test(id)) notFound();

  const order = await db.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) notFound();

  const rows: [string, React.ReactNode][] = [
    ["Fecha", formatDate(order.createdAt)],
    ["Cliente", order.customerName],
    [
      "Teléfono",
      <a key="tel" href={whatsappUrl(order.customerPhone, `Hola ${order.customerName}, te escribimos de Vergel por tu pedido N.º ${order.number}.`)} className="underline" target="_blank" rel="noopener noreferrer">
        {order.customerPhone} (WhatsApp)
      </a>,
    ],
    ["Entrega", order.deliveryMethod === "DELIVERY" ? `Envío a ${order.deliveryAddress ?? "—"}` : "Retira en el local"],
    ...(order.deliveryMethod === "DELIVERY"
      ? ([["Barrio", order.deliveryNeighborhood ?? "—"]] as [string, React.ReactNode][])
      : []),
    ["Nota", order.deliveryNotes ?? "—"],
    ["Pagado", order.paidAt ? formatDate(order.paidAt) : "—"],
    ["Pago de Mercado Pago", order.mpPaymentId ?? "—"],
    ["Venta en el sistema", order.erpSaleId ?? (order.status === "PAID" ? "Pendiente de registrar" : "—")],
  ];

  return (
    <section>
      <Link href="/admin" className="underline">
        ← Volver a pedidos
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-4xl">Pedido N.º {order.number}</h1>
        <span className={`rounded-full border-2 border-ink px-3 py-1 font-bold ${STATUS_CLASS[order.status]}`}>
          {STATUS_LABEL[order.status]}
        </span>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <dl className="card space-y-2 p-5">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm font-bold text-ink-soft">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="card p-5">
          <h2 className="text-2xl">Productos</h2>
          <ul className="mt-2 divide-y divide-kraft-dark">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 py-2">
                <span>
                  {i.name} × {i.quantity.toNumber()} <span className="text-sm text-ink-soft">({i.sku})</span>
                </span>
                <span className="tabular-nums">{formatPrice(i.lineTotal.toNumber())}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t-2 border-ink pt-3">
            <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{formatPrice(order.subtotal.toNumber())}</dd></div>
            <div className="flex justify-between"><dt>Envío</dt><dd className="tabular-nums">{formatPrice(order.shippingCost.toNumber())}</dd></div>
            <div className="flex justify-between text-xl font-bold"><dt>Total</dt><dd className="tabular-nums">{formatPrice(order.total.toNumber())}</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}
