import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <nav aria-label="Panel" className="mb-6 flex flex-wrap items-center gap-3 border-b-2 border-ink pb-4">
        <span className="mr-auto text-3xl font-hand">Panel</span>
        <Link href="/admin" className="btn-secondary">
          Pedidos
        </Link>
        <Link href="/admin/arrepentimientos" className="btn-secondary">Arrepentimientos</Link>
        <Link href="/admin/sincronizacion" className="btn-secondary">
          Sincronización
        </Link>
        <form action={logout}>
          <button type="submit" className="btn-secondary">
            Salir
          </button>
        </form>
      </nav>
      {db ? (
        children
      ) : (
        <p className="card p-4">Falta configurar la base de datos (DATABASE_URL): todavía no hay pedidos para mostrar.</p>
      )}
    </div>
  );
}
