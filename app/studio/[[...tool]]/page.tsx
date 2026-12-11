import type { Metadata } from "next";
import { isSanityConfigured } from "@/lib/env/public";
import Studio from "./Studio";

export const metadata: Metadata = {
  title: "Contenido · Vergel",
  robots: { index: false, follow: false },
};

export default function StudioPage() {
  if (!isSanityConfigured) {
    return (
      <main className="mx-auto max-w-xl p-8">
        <h1 className="text-2xl font-bold">Falta configurar Sanity</h1>
        <p className="mt-2">
          Completá NEXT_PUBLIC_SANITY_PROJECT_ID en .env.local y reiniciá el servidor.
        </p>
      </main>
    );
  }
  return <Studio />;
}
