"use client";

import Link from "next/link";
import { useState } from "react";
import ProductEditForm, { type ProductFormDefaults } from "./ProductEditForm";

/** Una fila de "Precios y stock", con los textos ya formateados en el servidor. */
export interface ProductRowView {
  sku: string;
  name: string;
  /** Nombre cargado a mano, si es distinto del de Sanity. */
  manualName: string | null;
  price: string;
  listPrice: string;
  stock: string;
  reserved: string;
  available: string;
  active: string;
  updated: { who: string; when: string } | null;
  flags: string[];
  defaults: ProductFormDefaults;
}

const COLUMNS = 10;

export default function ProductRow({ row }: { row: ProductRowView }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr className="border-b border-kraft-dark align-top">
        <td className="p-3">
          <Link href={`/admin/productos/${encodeURIComponent(row.sku)}`} className="font-bold break-all underline">
            {row.sku}
          </Link>
        </td>
        <td className="min-w-48 p-3">
          <span className="font-bold">{row.name}</span>
          {row.manualName && <span className="block text-sm text-ink-soft">En la carga: {row.manualName}</span>}
          {row.flags.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-1">
              {row.flags.map((flag) => (
                <li key={flag} className="rounded-full border-2 border-alert bg-alert-soft px-2 text-xs font-bold text-alert">
                  {flag}
                </li>
              ))}
            </ul>
          )}
        </td>
        <td className="p-3 text-right tabular-nums">{row.price}</td>
        <td className="p-3 text-right tabular-nums">{row.listPrice}</td>
        <td className="p-3 text-right tabular-nums">{row.stock}</td>
        <td className="p-3 text-right tabular-nums">{row.reserved}</td>
        <td className="p-3 text-right font-bold tabular-nums">{row.available}</td>
        <td className="p-3">{row.active}</td>
        <td className="p-3 text-sm">
          {row.updated ? (
            <>
              <span className="block font-bold">{row.updated.who}</span>
              <span className="tabular-nums text-ink-soft">{row.updated.when}</span>
            </>
          ) : (
            "—"
          )}
        </td>
        <td className="p-3">
          <button type="button" className="btn-secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? "Cerrar" : "Editar"}
            <span className="sr-only"> {row.sku}</span>
          </button>
        </td>
      </tr>
      {open && (
        <tr className="border-b-2 border-ink bg-kraft">
          <td colSpan={COLUMNS} className="p-4">
            <ProductEditForm sku={row.sku} defaults={row.defaults} />
          </td>
        </tr>
      )}
    </>
  );
}
