import { dayInAr, MAX_EXPORT_DAYS } from "@/lib/manual/export";

/** Descarga de pedidos en CSV por rango de fechas (los dos días incluidos). */
export default function OrdersExportForm() {
  const today = new Date();
  const hasta = dayInAr(today);
  const desde = dayInAr(new Date(today.getTime() - 29 * 86_400_000));
  return (
    <details className="mt-4">
      <summary className="cursor-pointer font-bold">Exportar pedidos a CSV</summary>
      <form method="get" action="/admin/pedidos/exportar" className="card mt-3 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label htmlFor="exportar-desde" className="mb-1 block font-bold">
            Desde
          </label>
          <input id="exportar-desde" name="desde" type="date" defaultValue={desde} max={hasta} required className="field" />
        </div>
        <div>
          <label htmlFor="exportar-hasta" className="mb-1 block font-bold">
            Hasta
          </label>
          <input id="exportar-hasta" name="hasta" type="date" defaultValue={hasta} max={hasta} required className="field" />
        </div>
        <button type="submit" className="btn-secondary">
          Descargar CSV
        </button>
        <p className="w-full text-sm text-ink-soft">
          Hasta {MAX_EXPORT_DAYS} días. El archivo tiene nombre y teléfono de los clientes: guardalo en un lugar seguro y
          borralo cuando ya no lo necesites.
        </p>
      </form>
    </details>
  );
}
