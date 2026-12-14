import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <nav aria-label="Panel" className="mb-6 flex flex-wrap items-center gap-3 border-b-2 border-ink pb-4">
        <p className="mr-auto">
          <span className="block text-3xl font-hand">Panel</span>
          <span className="text-sm text-ink-soft">Entraste como {admin.displayName}</span>
        </p>
        <Link href="/admin" className="btn-secondary">
          Pedidos
        </Link>
        <Link href="/admin/arrepentimientos" className="btn-secondary">Arrepentimientos</Link>
        <Link href="/admin/sincronizacion" className="btn-secondary">
          Sincronización
        </Link>
        <Link href="/admin/productos" className="btn-secondary">Precios y stock</Link>
        {admin.role === "OWNER" && (
          <>
            <Link href="/admin/usuarios" className="btn-secondary">
              Usuarios
            </Link>
            <Link href="/admin/registro" className="btn-secondary">
              Registro
            </Link>
          </>
        )}
        <Link href="/admin/cuenta" className="btn-secondary">
          Cuenta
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
