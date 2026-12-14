import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { formatDate } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { isEmailContact } from "@/lib/revocation/schema";
import { resolveRevocation } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Arrepentimientos" };

export default async function RevocationsPage() {
  await requireAdmin();
  if (!db) return null;

  const requests = await db.revocationRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
  // Vincula con el pedido solo acá, en el panel: el formulario público nunca dice si un pedido existe.
  const numbers = [...new Set(requests.flatMap((r) => (r.orderNumber ? [r.orderNumber] : [])))];
  const orders = numbers.length
    ? await db.order.findMany({ where: { number: { in: numbers } }, select: { id: true, number: true } })
    : [];
  const orderIds = new Map(orders.map((o) => [o.number, o.id]));
  const pending = requests.filter((r) => r.status === "NUEVA").length;

  return (
    <section>
      <h1 className="text-4xl">Arrepentimientos</h1>
      <p className="mt-2">
        Hay que contactar a la persona y confirmar el código dentro de las 24 horas (Disposición SSDCyLC 954/2025).
      </p>
      {pending > 0 && (
        <p role="status" className="mt-3 rounded-xl border-2 border-alert bg-alert-soft p-3 font-bold text-alert">
          {pending} pedido(s) de arrepentimiento sin resolver.
        </p>
      )}

      {requests.length === 0 ? (
        <p className="mt-6">Todavía no hay pedidos de arrepentimiento.</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="card w-full text-left">
            <thead className="border-b-2 border-ink">
              <tr>
                <th scope="col" className="p-3">Código</th>
                <th scope="col" className="p-3">Fecha</th>
                <th scope="col" className="p-3">Pedido</th>
                <th scope="col" className="p-3">Nombre</th>
                <th scope="col" className="p-3">Contacto</th>
                <th scope="col" className="p-3">Comentario</th>
                <th scope="col" className="p-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => {
                const orderId = r.orderNumber ? orderIds.get(r.orderNumber) : undefined;
                return (
                  <tr key={r.id} className="border-b border-kraft-dark align-top">
                    <td className="p-3 font-mono font-bold">{r.code}</td>
                    <td className="p-3 tabular-nums">{formatDate(r.createdAt)}</td>
                    <td className="p-3">
                      {r.orderNumber === null ? (
                        "—"
                      ) : orderId ? (
                        <Link href={`/admin/pedidos/${orderId}`} className="font-bold underline">
                          {r.orderNumber}
                        </Link>
                      ) : (
                        <span>
                          {r.orderNumber} <span className="text-sm font-bold text-alert">(no existe)</span>
                        </span>
                      )}
                    </td>
                    <td className="p-3">{r.name}</td>
                    <td className="p-3 break-all">
                      {isEmailContact(r.contact) ? (
                        <a href={`mailto:${r.contact}`} className="underline">
                          {r.contact}
                        </a>
                      ) : (
                        <a href={`tel:${r.contact}`} className="underline">
                          {r.contact}
                        </a>
                      )}
                    </td>
                    <td className="max-w-xs p-3 break-words whitespace-pre-line">{r.message ?? "—"}</td>
                    <td className="p-3">
                      {r.status === "NUEVA" ? (
                        <form action={resolveRevocation}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className="btn-secondary">
                            Marcar resuelto
                          </button>
                        </form>
                      ) : (
                        <span className="rounded-full border-2 border-ink bg-olive-soft px-2 py-0.5 text-sm font-bold">
                          Resuelto{r.resolvedAt && ` el ${formatDate(r.resolvedAt)}`}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
