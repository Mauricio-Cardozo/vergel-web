import Link from "next/link";
import VergelLogo from "@/components/brand/VergelLogo";
import { LEGAL_PATHS } from "@/lib/legal/content";
import CartButton from "./CartButton";

export default function SiteHeader() {
  return (
    <>
      {/* Botón de arrepentimiento a simple vista y desde el primer acceso (Disposición SSDCyLC 954/2025). */}
      <div className="bg-ink text-kraft">
        <div className="mx-auto flex max-w-6xl justify-end px-4">
          <Link
            href={LEGAL_PATHS.revocation}
            className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4"
          >
            Botón de arrepentimiento
          </Link>
        </div>
      </div>
      <header className="sticky top-0 z-30 border-b-2 border-ink bg-kraft/95 backdrop-blur">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:btn-secondary"
        >
          Saltar al contenido
        </a>
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2">
          <Link href="/" aria-label="Vergel, ir al inicio" className="shrink-0">
            <VergelLogo className="h-[4.5rem] w-auto" />
          </Link>
          <nav aria-label="Principal" className="ml-auto flex items-center gap-1">
            <Link
              href="/#productos"
              className="hidden min-h-11 items-center rounded-full px-3 font-bold hover:bg-mustard-soft sm:flex"
            >
              Productos
            </Link>
            <Link
              href="/#visitanos"
              className="hidden min-h-11 items-center rounded-full px-3 font-bold hover:bg-mustard-soft sm:flex"
            >
              Visitanos
            </Link>
            <CartButton />
          </nav>
        </div>
      </header>
    </>
  );
}
