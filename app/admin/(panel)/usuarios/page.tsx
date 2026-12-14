import { listAdminUsers, listOpenSessions } from "@/lib/admin/accounts";
import { requireOwner, requireSession } from "@/lib/admin/auth";
import { ROLE_LABEL, formatDate } from "@/lib/admin/format";
import { requireDb } from "@/lib/db";
import { ActiveToggleForm, CloseSessionForm, CreateUserForm, EditUserForm, ResetPasswordForm } from "./UserForms";

export const dynamic = "force-dynamic";

const badge = "rounded-full border-2 border-ink px-2 py-0.5 text-sm font-bold";

export default async function UsersPage() {
  const owner = await requireOwner();
  const { sessionId: currentSessionId } = await requireSession();
  const db = requireDb();
  const now = new Date();
  const [users, sessions] = await Promise.all([listAdminUsers(db), listOpenSessions(db, now)]);

  return (
    <section>
      <h1 className="text-4xl">Usuarios</h1>
      <p className="mt-2 text-ink-soft">
        Cada persona entra con su propia cuenta, así el registro muestra quién hizo cada cosa. Las cuentas no se
        borran: se desactivan.
      </p>

      <h2 className="mt-8 text-2xl">Cuentas</h2>
      <ul className="mt-3 space-y-3">
        {users.map((user) => {
          const isSelf = user.id === owner.userId;
          const locked = user.lockedUntil !== null && user.lockedUntil > now;
          return (
            <li key={user.id} className={`card p-4 ${user.active ? "" : "bg-kraft"}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-lg font-bold">{user.displayName}</span>
                <span className="text-ink-soft">{user.username}</span>
                <span className={`${badge} ${user.role === "OWNER" ? "bg-mustard-soft" : "bg-paper"}`}>
                  {ROLE_LABEL[user.role]}
                </span>
                {!user.active && <span className={`${badge} bg-kraft-dark`}>Desactivada</span>}
                {locked && user.lockedUntil && (
                  <span className={`${badge} bg-alert-soft text-alert`}>
                    Bloqueada hasta {formatDate(user.lockedUntil)}
                  </span>
                )}
                {isSelf && <span className="text-sm font-bold">(vos)</span>}
                <span className="ml-auto text-sm tabular-nums text-ink-soft">
                  Última entrada: {user.lastLoginAt ? formatDate(user.lastLoginAt) : "nunca"}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                <details>
                  <summary className="cursor-pointer font-bold underline">Cambiar nombre o rol</summary>
                  <EditUserForm user={{ id: user.id, displayName: user.displayName, role: user.role }} isSelf={isSelf} />
                </details>
                {!isSelf && (
                  <details>
                    <summary className="cursor-pointer font-bold underline">Poner una contraseña nueva</summary>
                    <ResetPasswordForm userId={user.id} />
                  </details>
                )}
                {!isSelf && <ActiveToggleForm userId={user.id} active={user.active} name={user.displayName} />}
              </div>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-8 text-2xl">Crear una cuenta</h2>
      <CreateUserForm />

      <h2 className="mt-8 text-2xl">Sesiones abiertas</h2>
      <p className="mt-1 text-ink-soft">
        Si alguien perdió el celular o dejó el panel abierto en otra compu, cerrá esa sesión acá.
      </p>
      {sessions.length === 0 ? (
        <p className="mt-3">No hay sesiones abiertas.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="card w-full text-left">
            <thead className="border-b-2 border-ink">
              <tr>
                <th scope="col" className="p-3">Cuenta</th>
                <th scope="col" className="p-3">Navegador</th>
                <th scope="col" className="p-3">Entró</th>
                <th scope="col" className="p-3">Último uso</th>
                <th scope="col" className="p-3">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id} className="border-b border-kraft-dark align-top">
                  <td className="p-3">
                    {session.user.displayName} <span className="text-sm text-ink-soft">({session.user.username})</span>
                  </td>
                  <td className="p-3">{session.userAgent ?? "—"}</td>
                  <td className="p-3 tabular-nums">{formatDate(session.createdAt)}</td>
                  <td className="p-3 tabular-nums">{formatDate(session.lastSeenAt)}</td>
                  <td className="p-3">
                    {session.id === currentSessionId ? (
                      <span className="text-sm font-bold">Esta sesión</span>
                    ) : (
                      <CloseSessionForm sessionId={session.id} label={session.user.displayName} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
