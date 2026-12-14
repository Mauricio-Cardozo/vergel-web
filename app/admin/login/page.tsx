import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdmin, getAdminSetupState } from "@/lib/admin/auth";
import LoginForm from "./LoginForm";
import SetupForm from "./SetupForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false } };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  const state = await getAdminSetupState();
  return (
    <section className="mx-auto max-w-sm px-4 py-16">
      <div className="card p-6">
        <h1 className="text-4xl">Panel de Vergel</h1>
        {state === "ready" && <LoginForm />}
        {state === "setup" && (
          <>
            <h2 className="mt-4 text-2xl">Crear la primera cuenta</h2>
            <p className="mt-2 text-sm text-ink-soft">
              Todavía no hay cuentas. La primera es la del dueño: después, desde Usuarios, creás las del resto.
            </p>
            <SetupForm />
          </>
        )}
        {state === "needs-key" && (
          <p className="mt-3">
            Todavía no hay cuentas. Para crear la primera falta configurar la clave de instalación (ADMIN_PASSWORD) en
            el servidor.
          </p>
        )}
        {state === "no-db" && (
          <p className="mt-3">El panel todavía no está configurado: falta la base de datos (DATABASE_URL).</p>
        )}
      </div>
    </section>
  );
}
