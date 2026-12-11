import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin, isAdminConfigured } from "@/lib/admin/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false } };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <section className="mx-auto max-w-sm px-4 py-16">
      <div className="card p-6">
        <h1 className="text-4xl">Panel de Vergel</h1>
        {isAdminConfigured() ? (
          <LoginForm />
        ) : (
          <p className="mt-3">El panel todavía no está configurado (faltan ADMIN_PASSWORD y ADMIN_SESSION_SECRET).</p>
        )}
      </div>
    </section>
  );
}
