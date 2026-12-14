import type { Metadata } from "next";
import Link from "next/link";
import ImportApplyForm from "@/components/admin/ImportApplyForm";
import ImportUploadForm from "@/components/admin/ImportUploadForm";
import ManualModeNotice from "@/components/admin/ManualModeNotice";
import { requireAdmin } from "@/lib/admin/auth";
import { formatDate } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { getImportBatch, IMPORT_TTL_MINUTES } from "@/lib/manual/batches";
import { FIELD_NAMES } from "@/lib/manual/columns";
import { FIELD_LABEL, formatChangeValue } from "@/lib/manual/format";
import type { ImportSummary, PreviewRow } from "@/lib/manual/import";
import { batchIdSchema } from "@/lib/manual/schemas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Importar CSV" };

/** En la vista previa se listan hasta estas filas por tabla; el resto se aplica igual. */
const MAX_PREVIEW_ROWS = 1000;

const DELIMITER_LABEL: Record<string, string> = { ";": "punto y coma", ",": "coma", "\t": "tabulación" };

function Notice({ tone, children }: { tone: "ok" | "warn" | "error"; children: React.ReactNode }) {
  const cls =
    tone === "ok"
      ? "border-olive bg-olive-soft"
      : tone === "warn"
        ? "border-ink bg-mustard-soft"
        : "border-alert bg-alert-soft text-alert";
  return (
    <div role="status" className={`mt-4 rounded-xl border-2 p-3 ${cls}`}>
      {children}
    </div>
  );
}

function PreviewTable({ title, rows }: { title: string; rows: PreviewRow[] }) {
  if (rows.length === 0) return null;
  const shown = rows.slice(0, MAX_PREVIEW_ROWS);
  return (
    <section className="mt-8">
      <h2 className="text-2xl">
        {title} ({rows.length})
      </h2>
      {rows.length > shown.length && (
        <p className="mt-1 text-ink-soft">
          Se muestran {shown.length} de {rows.length}; se aplican todos.
        </p>
      )}
      <div className="mt-3 overflow-x-auto">
        <table className="card w-full text-left">
          <caption className="sr-only">{title}</caption>
          <thead className="border-b-2 border-ink">
            <tr>
              <th scope="col" className="p-3">Fila</th>
              <th scope="col" className="p-3">SKU</th>
              <th scope="col" className="p-3">Nombre</th>
              <th scope="col" className="p-3">Cambios</th>
              <th scope="col" className="p-3">Avisos</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.sku} className={`border-b border-kraft-dark align-top ${r.warnings.length > 0 ? "bg-mustard-soft" : ""}`}>
                <td className="p-3">{r.row}</td>
                <td className="p-3 font-mono">{r.sku}</td>
                <td className="p-3">
                  {r.name}
                  {r.inSanity === false && <span className="block text-sm text-ink-soft">Sin ficha en Sanity</span>}
                </td>
                <td className="p-3">
                  <ul>
                    {r.changes.map((c) => (
                      <li key={c.field}>
                        <span className="font-bold">{FIELD_LABEL[c.field]}:</span>{" "}
                        {c.from === null && c.field !== "listPrice" ? "" : `${formatChangeValue(c.field, c.from, r.unit)} → `}
                        {formatChangeValue(c.field, c.to, r.unit)}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="p-3">
                  {r.warnings.length > 0 && (
                    <ul className="font-bold">
                      {r.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Summary({ summary }: { summary: ImportSummary }) {
  return (
    <>
      <dl className="card mt-6 grid gap-x-6 gap-y-2 p-5 sm:grid-cols-[max-content_1fr]">
        <dt className="font-bold">Archivo</dt>
        <dd>
          {summary.fileName} ({summary.encoding}, separado por {DELIMITER_LABEL[summary.delimiter] ?? summary.delimiter})
        </dd>
        <dt className="font-bold">Columnas leídas</dt>
        <dd>
          {summary.columns.map((c) => `${FIELD_NAMES[c.field]} ← «${c.header}»`).join(" · ")}
          {summary.ignoredColumns.length > 0 && (
            <span className="block text-sm text-ink-soft">Se ignoran: {summary.ignoredColumns.join(", ")}</span>
          )}
        </dd>
        <dt className="font-bold">Filas</dt>
        <dd>
          {summary.totalRows} en el archivo: {summary.created.length} nuevos, {summary.updated.length} con cambios,{" "}
          {summary.unchanged} sin cambios
          {summary.skipped > 0 && `, ${summary.skipped} nuevos sin precio ni stock (se ignoran)`}
          {summary.errorCount > 0 && `, ${summary.errorCount} con errores (no se aplican)`}.
        </dd>
      </dl>
      {summary.errorCount > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl">Filas con errores ({summary.errorCount})</h2>
          <p className="mt-1 text-ink-soft">
            Estas filas no se aplican. Corregilas en el archivo y volvé a subirlo, o aplicá el resto ahora.
            {summary.errorCount > summary.errors.length && ` Se muestran las primeras ${summary.errors.length}.`}
          </p>
          <ul className="card mt-3 grid gap-1 p-4">
            {summary.errors.map((e, i) => (
              <li key={`${e.row}-${i}`}>
                <span className="font-bold">Fila {e.row}</span>
                {e.sku && <span className="font-mono"> ({e.sku})</span>}: {e.message}
              </li>
            ))}
          </ul>
        </section>
      )}
      <PreviewTable title="Productos nuevos" rows={summary.created} />
      <PreviewTable title="Cambios" rows={summary.updated} />
    </>
  );
}

export default async function ImportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  await requireAdmin();
  if (!db) return null;
  const lote = batchIdSchema.safeParse((await searchParams).lote);
  const batch = lote.success ? await getImportBatch(lote.data) : null;

  const header = (
    <>
      <p>
        <Link href="/admin/productos" className="underline">
          ← Precios y stock
        </Link>
      </p>
      <h1 className="mt-2 text-4xl">Importar CSV</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">
        Subí la lista de precios y stock (por ejemplo, la que exporta POSBerry). Primero vas a ver una vista previa y
        nada cambia hasta que toques «Aplicar cambios». Los productos que no están en el archivo no se tocan: no se
        desactivan ni cambian su stock.
      </p>
      <ManualModeNotice />
    </>
  );

  if (!batch) {
    return (
      <section>
        {header}
        {lote.success && (
          <Notice tone="error">No encontramos esa vista previa (pudo haber vencido hace rato). Subí el archivo de nuevo.</Notice>
        )}
        <ImportUploadForm />
      </section>
    );
  }

  const { summary } = batch;
  const changeCount = summary.created.length + summary.updated.length;

  if (batch.appliedAt) {
    return (
      <section>
        {header}
        <Notice tone="ok">
          <p className="font-bold">
            Importación aplicada el {formatDate(batch.appliedAt)} por {batch.appliedBy}: {summary.created.length} nuevos y{" "}
            {summary.updated.length} con cambios.
          </p>
          <p className="mt-1">
            <Link href="/admin/productos" className="underline">
              Ver precios y stock
            </Link>
          </p>
        </Notice>
        <Summary summary={summary} />
        <h2 className="mt-10 text-2xl">Importar otro archivo</h2>
        <ImportUploadForm />
      </section>
    );
  }

  const expired = batch.expiresAt <= new Date();
  return (
    <section>
      {header}
      <h2 className="mt-8 text-3xl">Vista previa</h2>
      {expired ? (
        <Notice tone="error">
          Esta vista previa venció (dura {IMPORT_TTL_MINUTES} minutos). Subí el archivo de nuevo para ver los datos de
          ahora.
        </Notice>
      ) : (
        <p className="mt-2">
          Vence a las {formatDate(batch.expiresAt)}. Si mientras tanto alguien cambia un producto en el panel o entra una
          venta, se aplica igual lo que ves acá.
        </p>
      )}
      {summary.warningCount > 0 && !expired && (
        <Notice tone="warn">
          Hay {summary.warningCount} {summary.warningCount === 1 ? "aviso" : "avisos"}: precios en 0 o que cambian más de
          50 %. Revisá las filas marcadas antes de aplicar.
        </Notice>
      )}
      {summary.notInSanity > 0 && (
        <p className="mt-3 text-ink-soft">
          {summary.notInSanity} productos no tienen ficha en Sanity: se guardan, pero la web no los muestra hasta que se
          cargue la ficha.
        </p>
      )}
      <Summary summary={summary} />
      {!expired &&
        (changeCount > 0 ? (
          <ImportApplyForm batchId={batch.id} changeCount={changeCount} warningCount={summary.warningCount} />
        ) : (
          <Notice tone="ok">No hay nada para cambiar: todo coincide con lo cargado.</Notice>
        ))}
      <h2 className="mt-10 text-2xl">Subir otro archivo</h2>
      <ImportUploadForm />
    </section>
  );
}
