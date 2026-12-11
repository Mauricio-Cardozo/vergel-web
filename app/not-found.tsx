import Link from "next/link";
import Otter from "@/components/brand/Otter";

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <Otter className="h-56 w-auto" />
      <h1 className="text-6xl">Uy, esto no está</h1>
      <p className="text-lg">Buscamos en todas las góndolas y no encontramos esta página.</p>
      <Link href="/" className="btn-primary">
        Volver al inicio
      </Link>
    </section>
  );
}
