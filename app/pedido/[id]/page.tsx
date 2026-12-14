import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Otter from "@/components/brand/Otter";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { LEGAL_PATHS, REVOCATION_DAYS } from "@/lib/legal/content";
import OrderStatusWatcher from "./OrderStatusWatcher";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tu pedido",
  robots: { index: false, follow: false },
};

const ID = /^c[a-z0-9]{20,32}$/;

const MESSAGES = {
  PAID: { title: "¡Gracias por tu compra!", text: "Recibimos el pago. Te escribimos por WhatsApp cuando esté listo." },
  PENDING: { title: "Estamos esperando el pago", text: "Si ya pagaste, en unos segundos se actualiza esta página." },
  EXPIRED: { title: "El pedido venció", text: "Pasó el tiempo para pagar y liberamos los productos. Podés armarlo de nuevo." },
  CANCELLED: { title: "El pedido se canceló", text: "No se hizo ningún cobro. Podés intentarlo de nuevo." },
} as const;

// Muestra solo el estado y los productos: ningún dato personal, porque el
// enlace vuelve desde Mercado Pago y puede quedar en el historial.
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id) || !db) notFound();

  const order = await db.order.findUnique({
    where: { id },
    select: {
      number: true,
      status: true,
      deliveryMethod: true,
      subtotal: true,
      shippingCost: true,
      total: true,
      items: { select: { sku: true, name: true, quantity: true, lineTotal: true } },
    },
  });
  if (!order) notFound();

  const message = MESSAGES[order.status];

  return (
    <section className="mx-auto max-w-2xl px-4 py-12">
      <OrderStatusWatcher status={order.status} />
      <div className="card p-6 text-center">
        <Otter className="mx-auto h-28 w-auto" />
        <p className="mt-4 text-sm font-bold uppercase tracking-wide text-ink-soft">Pedido N.º {order.number}</p>
        <h1 className="mt-1 text-4xl">{message.title}</h1>
        <p className="mt-2" role="status">
          {message.text}
        </p>
      </div>

      <div className="card mt-6 p-6">
        <h2 className="text-2xl">Detalle</h2>
        <ul className="mt-3 divide-y-2 divide-kraft-dark">
          {order.items.map((item) => (
            <li key={item.sku} className="flex justify-between gap-4 py-2">
              <span>
                {item.name} × {item.quantity.toNumber()}
              </span>
              <span className="tabular-nums">{formatPrice(item.lineTotal.toNumber())}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t-2 border-ink pt-3">
          <div className="flex justify-between">
            <dt>{order.deliveryMethod === "DELIVERY" ? "Envío" : "Retiro en el local"}</dt>
            <dd className="tabular-nums">
              {order.shippingCost.isZero() ? "Sin cargo" : formatPrice(order.shippingCost.toNumber())}
            </dd>
          </div>
          <div className="flex justify-between text-xl font-bold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatPrice(order.total.toNumber())}</dd>
          </div>
        </dl>
      </div>

      <p className="mt-6 text-center text-sm">
        Tenés {REVOCATION_DAYS} días corridos desde que recibís el pedido para arrepentirte, sin costo. Usá el{" "}
        <Link href={LEGAL_PATHS.revocation} className="font-bold underline">
          Botón de arrepentimiento
        </Link>{" "}
        con tu número de pedido ({order.number}).
      </p>

      <p className="mt-8 text-center">
        <Link href="/#productos" className="btn-secondary">
          Volver a la tienda
        </Link>
      </p>
    </section>
  );
}
