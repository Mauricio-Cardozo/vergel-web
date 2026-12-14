import Link from "next/link";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import { formatDate } from "@/lib/admin/format";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const OPERATIONS: Record<string, string> = {
  "sync-stock": "Stock desde el sistema",
  "commit-sale": "Venta al sistema",
  "expire-orders": "Pedidos vencidos",
  "payment-mismatch": "Importe no coincide",
  "late-payment": "Pago fuera de término",
  "payment-reversed": "Devolución o contracargo",
  "sale-shortfall": "Venta con más de lo cargado",
  "import-csv": "Importación de CSV",
};

const filterSchema = z.object({ solo: z.literal("errores").optional().catch(undefined) });

export default async function SyncPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  await requireAdmin();
  if (!db) return null;
  const { solo } = filterSchema.parse(await searchParams);

  const logs = await db.syncLog.findMany({
    where: solo ? { status: "ERROR" } : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <section>
      <h1 className="text-4xl">Sincronización</h1>
      <p className="mt-2 text-ink-soft">Últimos 100 registros. Los errores necesitan que alguien los revise.</p>
      <nav aria-label="Filtrar" className="mt-4 flex gap-2">
        <Link href="/admin/sincronizacion" className="btn-secondary" aria-current={!solo ? "page" : undefined}>
          Todo
        </Link>
        <Link href="/admin/sincronizacion?solo=errores" className="btn-secondary" aria-current={solo ? "page" : undefined}>
          Solo errores
        </Link>
      </nav>
      {logs.length === 0 ? (
        <p className="mt-6">Todavía no hay registros.</p>
      ) : (
        <ul className="mt-6 space-y-2">
          {logs.map((log) => {
            const error = log.status === "ERROR";
            return (
              <li key={log.id} className={`card p-4 ${error ? "border-alert bg-alert-soft" : ""}`}>
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className={`font-bold ${error ? "text-alert" : ""}`}>{error ? "Error" : "OK"}</span>
                  <span className="font-bold">{OPERATIONS[log.operation] ?? log.operation}</span>
                  {log.reference && <span>{log.reference}</span>}
                  <span className="ml-auto text-sm tabular-nums text-ink-soft">{formatDate(log.createdAt)}</span>
                </div>
                {(log.message || log.itemsCount !== null) && (
                  <p className="mt-1 text-sm">
                    {log.itemsCount !== null && `${log.itemsCount} ${log.itemsCount === 1 ? "ítem" : "ítems"}. `}
                    {log.message}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
