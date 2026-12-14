import Link from "next/link";
import { z } from "zod";
import OrdersExportForm from "@/components/admin/OrdersExportForm";
import { requireAdmin } from "@/lib/admin/auth";
import { STATUS_CLASS, STATUS_LABEL, formatDate } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUSES = ["PENDING", "PAID", "EXPIRED", "CANCELLED"] as const;
const filterSchema = z.object({ estado: z.enum(STATUSES).optional().catch(undefined) });

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  await requireAdmin();
  if (!db) return null;
  const { estado } = filterSchema.parse(await searchParams);

  const [orders, pendingSales] = await Promise.all([
    db.order.findMany({
      where: estado ? { status: estado } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        number: true,
        status: true,
        customerName: true,
        deliveryMethod: true,
        total: true,
        erpSaleId: true,
        createdAt: true,
      },
    }),
    db.order.count({ where: { status: "PAID", erpSaleId: null } }),
  ]);

  return (
    <section>
      <h1 className="text-4xl">Pedidos</h1>
      {pendingSales > 0 && (
        <p role="status" className="mt-3 rounded-xl border-2 border-alert bg-alert-soft p-3 font-bold text-alert">
          {pendingSales} pedido(s) pagado(s) todavía no se registraron en el sistema de gestión. Se reintenta solo en cada
          sincronización; si sigue, revisá la pestaña Sincronización.
        </p>
      )}

      <nav aria-label="Filtrar por estado" className="mt-4 flex flex-wrap gap-2">
        <Link href="/admin" className="btn-secondary" aria-current={!estado ? "page" : undefined}>
          Todos
        </Link>
        {STATUSES.map((s) => (
          <Link key={s} href={`/admin?estado=${s}`} className="btn-secondary" aria-current={estado === s ? "page" : undefined}>
            {STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      <OrdersExportForm />

      {orders.length === 0 ? (
        <p className="mt-6">No hay pedidos{estado ? " con ese estado" : ""}.</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="card w-full text-left">
            <thead className="border-b-2 border-ink">
              <tr>
                <th scope="col" className="p-3">N.º</th>
                <th scope="col" className="p-3">Fecha</th>
                <th scope="col" className="p-3">Cliente</th>
                <th scope="col" className="p-3">Entrega</th>
                <th scope="col" className="p-3 text-right">Total</th>
                <th scope="col" className="p-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-kraft-dark">
                  <td className="p-3">
                    <Link href={`/admin/pedidos/${o.id}`} className="font-bold underline">
                      {o.number}
                    </Link>
                  </td>
                  <td className="p-3 tabular-nums">{formatDate(o.createdAt)}</td>
                  <td className="p-3">{o.customerName}</td>
                  <td className="p-3">{o.deliveryMethod === "DELIVERY" ? "Envío" : "Retiro"}</td>
                  <td className="p-3 text-right tabular-nums">{formatPrice(o.total.toNumber())}</td>
                  <td className="p-3">
                    <span className={`rounded-full border-2 border-ink px-2 py-0.5 text-sm font-bold ${STATUS_CLASS[o.status]}`}>
                      {STATUS_LABEL[o.status]}
                    </span>
                    {o.status === "PAID" && !o.erpSaleId && <span className="ml-2 text-sm font-bold text-alert">sin registrar</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
