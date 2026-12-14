import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ManualModeNotice from "@/components/admin/ManualModeNotice";
import ProductEditForm from "@/components/admin/ProductEditForm";
import { requireAdmin } from "@/lib/admin/auth";
import { formatDate } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getAdminProduct } from "@/lib/manual/admin";
import { FIELD_LABEL, FLAG_LABEL, SOURCE_LABEL, formDefaults, formatChangeValue, formatStock } from "@/lib/manual/format";
import type { ChangeField, ChangeSource } from "@/lib/manual/history";
import { skuSchema } from "@/lib/manual/schemas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Producto" };

const ORDER_ID = /^c[a-z0-9]{20,32}$/;

function Reference({ source, reference }: { source: string; reference: string | null }) {
  if (!reference) return null;
  if (source === "venta-web" && ORDER_ID.test(reference)) {
    return (
      <Link href={`/admin/pedidos/${reference}`} className="underline">
        Ver pedido
      </Link>
    );
  }
  if (source === "csv" && ORDER_ID.test(reference)) {
    return (
      <Link href={`/admin/productos/importar?lote=${reference}`} className="underline">
        Ver importación
      </Link>
    );
  }
  return null;
}

export default async function ProductDetailPage({ params }: { params: Promise<{ sku: string }> }) {
  await requireAdmin();
  const parsed = skuSchema.safeParse((await params).sku);
  if (!db || !parsed.success) notFound();

  const data = await getAdminProduct(parsed.data);
  if (!data) notFound();
  const { product, history } = data;
  const m = product.manual;
  const unit = m?.unit ?? "unidad";

  const rows: [string, React.ReactNode][] = [
    ["Precio", m ? formatPrice(Number(m.price)) : "Sin cargar"],
    ["Precio de lista (oferta)", m?.listPrice ? formatPrice(Number(m.listPrice)) : "—"],
    ["Stock", m ? formatStock(m.stock, unit) : "—"],
    ["Reservado por pedidos sin pagar", formatStock(product.reserved, unit)],
    ["Disponible para vender", product.available === null ? "—" : formatStock(product.available, unit)],
    ["Se vende en la web", m ? (m.active ? "Sí" : "No") : "—"],
    [
      "Ficha en Sanity",
      product.slug ? (
        <a key="ficha" href={`/producto/${product.slug}`} className="underline" target="_blank" rel="noopener noreferrer">
          /producto/{product.slug}
        </a>
      ) : (
        "No tiene"
      ),
    ],
    ["Última modificación", m ? `${m.updatedBy}, ${formatDate(m.updatedAt)}` : "—"],
  ];

  return (
    <section>
      <Link href="/admin/productos" className="underline">
        ← Volver a precios y stock
      </Link>
      <div className="mt-3 flex flex-wrap items-baseline gap-3">
        <h1 className="text-4xl">{product.name}</h1>
        <span className="font-bold text-ink-soft">{product.sku}</span>
      </div>
      {m && m.name !== product.name && <p className="text-ink-soft">En la carga: {m.name}</p>}
      {product.flags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {product.flags.map((f) => (
            <li key={f} className="rounded-full border-2 border-alert bg-alert-soft px-3 py-0.5 text-sm font-bold text-alert">
              {FLAG_LABEL[f]}
            </li>
          ))}
        </ul>
      )}
      <ManualModeNotice />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <dl className="card space-y-2 p-5">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm font-bold text-ink-soft">{label}</dt>
              <dd className="break-words tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="card p-5">
          <h2 className="mb-4 text-2xl">{m ? "Editar" : "Cargar precio y stock"}</h2>
          <ProductEditForm sku={product.sku} defaults={formDefaults(product.name, m)} />
        </div>
      </div>

      <h2 className="mt-8 text-3xl">Historial</h2>
      {history.length === 0 ? (
        <p className="mt-2">Todavía no hay cambios registrados.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="card w-full text-left">
            <caption className="sr-only">Últimos cambios de {product.name}</caption>
            <thead className="border-b-2 border-ink">
              <tr>
                <th scope="col" className="p-3">Fecha</th>
                <th scope="col" className="p-3">Dato</th>
                <th scope="col" className="p-3 text-right">Antes</th>
                <th scope="col" className="p-3 text-right">Después</th>
                <th scope="col" className="p-3">Origen</th>
                <th scope="col" className="p-3">Quién</th>
                <th scope="col" className="p-3">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-b border-kraft-dark align-top">
                  <td className="p-3 tabular-nums">{formatDate(h.createdAt)}</td>
                  <td className="p-3">{FIELD_LABEL[h.field as ChangeField] ?? h.field}</td>
                  <td className="p-3 text-right tabular-nums">{formatChangeValue(h.field, h.oldValue, unit)}</td>
                  <td className="p-3 text-right font-bold tabular-nums">{formatChangeValue(h.field, h.newValue, unit)}</td>
                  <td className="p-3">{SOURCE_LABEL[h.source as ChangeSource] ?? h.source}</td>
                  <td className="p-3">{h.actor}</td>
                  <td className="p-3 text-sm">
                    {h.note && <span className="block">{h.note}</span>}
                    <Reference source={h.source} reference={h.reference} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {history.length >= 100 && <p className="mt-2 text-sm text-ink-soft">Se muestran los últimos 100 cambios.</p>}
        </div>
      )}
    </section>
  );
}
