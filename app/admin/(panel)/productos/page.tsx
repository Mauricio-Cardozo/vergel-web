import type { Metadata } from "next";
import Link from "next/link";
import ManualModeNotice from "@/components/admin/ManualModeNotice";
import ProductRow, { type ProductRowView } from "@/components/admin/ProductRow";
import { requireAdmin } from "@/lib/admin/auth";
import { formatDate } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { filterAdminProducts, listAdminProducts, type AdminProduct } from "@/lib/manual/admin";
import { FLAG_LABEL, formDefaults, formatStock } from "@/lib/manual/format";
import { productListQuerySchema, type ProductFilter } from "@/lib/manual/schemas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Precios y stock" };

/** Más filas que esto se cortan: con la búsqueda se encuentra el resto. */
const MAX_ROWS = 500;

const quantity = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });

const FILTERS: { value: ProductFilter; label: string }[] = [
  { value: "sin-precio", label: "Sin precio" },
  { value: "sin-ficha", label: "Sin ficha en Sanity" },
  { value: "inactivos", label: "Inactivos" },
  { value: "reservados", label: "Con reservas" },
];

function toRow(p: AdminProduct): ProductRowView {
  const m = p.manual;
  return {
    sku: p.sku,
    name: p.name,
    manualName: m && m.name !== p.name ? m.name : null,
    price: m ? formatPrice(Number(m.price)) : "—",
    listPrice: m?.listPrice ? formatPrice(Number(m.listPrice)) : "—",
    stock: m ? formatStock(m.stock, m.unit) : "—",
    reserved: p.reserved > 0 ? quantity.format(p.reserved) : "0",
    available: p.available === null ? "—" : quantity.format(p.available),
    active: m ? (m.active ? "Sí" : "No") : "—",
    updated: m ? { who: m.updatedBy, when: formatDate(m.updatedAt) } : null,
    flags: p.flags.map((f) => FLAG_LABEL[f]),
    defaults: formDefaults(p.name, m),
  };
}

function filterHref(filtro: ProductFilter | undefined, q: string | undefined): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (filtro) params.set("filtro", filtro);
  const query = params.toString();
  return query ? `/admin/productos?${query}` : "/admin/productos";
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  await requireAdmin();
  if (!db) return null;
  const { q, filtro } = productListQuerySchema.parse(await searchParams);

  const { products, sanityOk } = await listAdminProducts();
  const filtered = filterAdminProducts(products, { q, filtro });
  const shown = filtered.slice(0, MAX_ROWS);
  const counts: Record<ProductFilter, number> = {
    "sin-precio": filterAdminProducts(products, { filtro: "sin-precio" }).length,
    "sin-ficha": filterAdminProducts(products, { filtro: "sin-ficha" }).length,
    inactivos: filterAdminProducts(products, { filtro: "inactivos" }).length,
    reservados: filterAdminProducts(products, { filtro: "reservados" }).length,
  };

  return (
    <section>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-4xl">Precios y stock</h1>
        <Link href="/admin/productos/importar" className="btn-secondary">
          Importar CSV
        </Link>
        {/* Descarga: <a> común para que no lo intercepte el router. */}
        <a href="/admin/productos/exportar" download className="btn-secondary">
          Exportar CSV
        </a>
      </div>
      <p className="mt-2 max-w-3xl text-ink-soft">
        Mientras el sistema de gestión no tenga API, la tienda vende con estos precios y este stock. Disponible es el
        stock menos lo reservado por pedidos web que todavía no se pagaron.
      </p>
      <ManualModeNotice />
      {!sanityOk && (
        <p role="status" className="mt-3 rounded-xl border-2 border-alert bg-alert-soft p-3 font-bold text-alert">
          No se pudieron leer las fichas de Sanity: se muestran solo los productos cargados a mano.
        </p>
      )}

      <form method="get" role="search" className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <label htmlFor="buscar-producto" className="mb-1 block font-bold">
            Buscar por nombre o código
          </label>
          <input id="buscar-producto" name="q" type="search" defaultValue={q ?? ""} maxLength={60} className="field" />
        </div>
        {filtro && <input type="hidden" name="filtro" value={filtro} />}
        <button type="submit" className="btn-secondary">
          Buscar
        </button>
      </form>

      <nav aria-label="Filtrar productos" className="mt-4 flex flex-wrap gap-2">
        <Link href={filterHref(undefined, q)} className="btn-secondary" aria-current={!filtro ? "page" : undefined}>
          Todos ({products.length})
        </Link>
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={filterHref(f.value, q)}
            className="btn-secondary"
            aria-current={filtro === f.value ? "page" : undefined}
          >
            {f.label} ({counts[f.value]})
          </Link>
        ))}
      </nav>

      {filtered.length === 0 ? (
        <p className="mt-6">
          {products.length === 0
            ? "Todavía no hay productos: cargá las fichas en Sanity o importá un CSV."
            : "No hay productos que coincidan."}
        </p>
      ) : (
        <>
          {filtered.length > shown.length && (
            <p className="mt-4" role="status">
              Se muestran {shown.length} de {filtered.length}. Buscá por nombre o código para encontrar el resto.
            </p>
          )}
          <div className="mt-6 overflow-x-auto">
            <table className="card w-full text-left">
              <caption className="sr-only">Precios y stock de los productos</caption>
              <thead className="border-b-2 border-ink">
                <tr>
                  <th scope="col" className="p-3">SKU</th>
                  <th scope="col" className="p-3">Nombre</th>
                  <th scope="col" className="p-3 text-right">Precio</th>
                  <th scope="col" className="p-3 text-right">Precio de lista (oferta)</th>
                  <th scope="col" className="p-3 text-right">Stock</th>
                  <th scope="col" className="p-3 text-right">Reservado</th>
                  <th scope="col" className="p-3 text-right">Disponible</th>
                  <th scope="col" className="p-3">Activo</th>
                  <th scope="col" className="p-3">Última modificación</th>
                  <th scope="col" className="p-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <ProductRow key={p.sku} row={toRow(p)} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
