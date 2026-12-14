import { requireAdmin } from "@/lib/admin/auth";
import { ROLE_LABEL } from "@/lib/admin/format";
import ChangePasswordForm from "./ChangePasswordForm";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const admin = await requireAdmin();
  return (
    <section className="max-w-lg">
      <h1 className="text-4xl">Mi cuenta</h1>
      <dl className="card mt-4 space-y-2 p-5">
        <div>
          <dt className="text-sm font-bold text-ink-soft">Nombre</dt>
          <dd>{admin.displayName}</dd>
        </div>
        <div>
          <dt className="text-sm font-bold text-ink-soft">Usuario</dt>
          <dd>{admin.username}</dd>
        </div>
        <div>
          <dt className="text-sm font-bold text-ink-soft">Rol</dt>
          <dd>{ROLE_LABEL[admin.role]}</dd>
        </div>
      </dl>

      <h2 className="mt-8 text-2xl">Cambiar la contraseña</h2>
      <p className="mt-1 text-ink-soft">
        Al cambiarla se cierran tus sesiones en otros dispositivos; esta queda abierta.
      </p>
      <ChangePasswordForm />
    </section>
  );
}
