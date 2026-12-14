import Link from "next/link";
import { z } from "zod";
import { AUDIT_ACTION_LABEL, AUDIT_ENTITY_LABEL, describeAuditDetail } from "@/lib/admin/audit";
import { requireOwner } from "@/lib/admin/auth";
import { formatDate } from "@/lib/admin/format";
import { requireDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const querySchema = z.object({ pagina: z.coerce.number().int().min(1).max(100_000).catch(1) });

/** Ids largos (sesiones, cuentas) acortados; el completo queda en el título. */
const shortId = (id: string) => (id.length > 16 ? `${id.slice(0, 8)}…` : id);

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  await requireOwner();
  const { pagina } = querySchema.parse(await searchParams);
  const rows = await requireDb().auditLog.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (pagina - 1) * PAGE_SIZE,
    take: PAGE_SIZE + 1,
    select: { id: true, username: true, action: true, entity: true, entityId: true, detail: true, createdAt: true },
  });
  const hasOlder = rows.length > PAGE_SIZE;
  const entries = rows.slice(0, PAGE_SIZE);

  return (
    <section>
      <h1 className="text-4xl">Registro</h1>
      <p className="mt-2 text-ink-soft">
        Quién hizo qué en el panel: entradas, intentos fallidos y cambios. No guarda contraseñas ni datos de clientes.
      </p>

      {entries.length === 0 ? (
        <p className="mt-6">{pagina === 1 ? "Todavía no hay registros." : "No hay registros en esta página."}</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="card w-full text-left">
            <caption className="sr-only">Registro del panel, página {pagina}</caption>
            <thead className="border-b-2 border-ink">
              <tr>
                <th scope="col" className="p-3">Fecha</th>
                <th scope="col" className="p-3">Quién</th>
                <th scope="col" className="p-3">Qué</th>
                <th scope="col" className="p-3">Sobre</th>
                <th scope="col" className="p-3">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr
                  key={entry.id}
                  className={`border-b border-kraft-dark align-top ${entry.action === "auth.login_failed" ? "bg-alert-soft" : ""}`}
                >
                  <td className="p-3 whitespace-nowrap tabular-nums">{formatDate(entry.createdAt)}</td>
                  <td className="p-3">{entry.username}</td>
                  <td className="p-3">{AUDIT_ACTION_LABEL[entry.action] ?? entry.action}</td>
                  <td className="p-3">
                    {AUDIT_ENTITY_LABEL[entry.entity] ?? entry.entity}
                    {entry.entityId && (
                      <span className="block text-sm text-ink-soft" title={entry.entityId}>
                        {shortId(entry.entityId)}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-sm">{describeAuditDetail(entry.detail)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <nav aria-label="Páginas del registro" className="mt-4 flex flex-wrap items-center gap-3">
        {pagina > 1 && (
          <Link href={pagina === 2 ? "/admin/registro" : `/admin/registro?pagina=${pagina - 1}`} className="btn-secondary">
            ← Más nuevos
          </Link>
        )}
        <span className="text-ink-soft">Página {pagina}</span>
        {hasOlder && (
          <Link href={`/admin/registro?pagina=${pagina + 1}`} className="btn-secondary">
            Más viejos →
          </Link>
        )}
      </nav>
    </section>
  );
}
