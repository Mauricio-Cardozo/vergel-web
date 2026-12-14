"use client";

import { useActionState, useId } from "react";
import { Field, FormStatus } from "@/components/admin/FormFields";
import { ROLE_LABEL } from "@/lib/admin/format";
import { INITIAL_FORM_STATE } from "@/lib/admin/form-state";
import { closeSession, createUser, resetUserPassword, setUserActive, updateUser } from "@/lib/admin/user-actions";

// Formularios de la página Usuarios. Todo se vuelve a validar en el servidor.

type Role = "OWNER" | "STAFF";

const USERNAME_HINT = "De 3 a 32 caracteres: letras sin acentos, números, punto, guion o guion bajo.";

const ROLES: { value: Role; hint: string }[] = [
  { value: "STAFF", hint: "Usa el panel, pero no maneja cuentas ni ve el registro." },
  { value: "OWNER", hint: "Además crea y desactiva cuentas y ve el registro." },
];

function RoleChoice({ defaultRole }: { defaultRole: string }) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">Rol</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {ROLES.map(({ value, hint }) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border-2 border-ink bg-paper p-3 has-[:checked]:bg-olive-soft"
          >
            <input
              type="radio"
              name="role"
              value={value}
              defaultChecked={defaultRole === value}
              required
              className="mt-0.5 size-5 shrink-0 accent-olive"
            />
            <span>
              <span className="block font-bold">{ROLE_LABEL[value]}</span>
              <span className="text-sm text-ink-soft">{hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PasswordFields({ idPrefix, hint }: { idPrefix: string; hint: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        id={`${idPrefix}-password`}
        name="password"
        type="password"
        label="Contraseña"
        hint={hint}
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={200}
      />
      <Field
        id={`${idPrefix}-confirm`}
        name="confirm"
        type="password"
        label="Repetí la contraseña"
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={200}
      />
    </div>
  );
}

export function CreateUserForm() {
  const [state, action, pending] = useActionState(createUser, INITIAL_FORM_STATE);
  const id = useId();
  return (
    <form action={action} className="card mt-3 space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={`${id}-username`}
          name="username"
          label="Usuario"
          hint={USERNAME_HINT}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={3}
          maxLength={32}
          defaultValue={state.values?.username}
        />
        <Field
          id={`${id}-name`}
          name="displayName"
          label="Nombre"
          hint="Así lo ven en el panel y en el registro."
          autoComplete="off"
          required
          minLength={2}
          maxLength={60}
          defaultValue={state.values?.displayName}
        />
      </div>
      <RoleChoice defaultRole={state.values?.role ?? "STAFF"} />
      <PasswordFields
        idPrefix={id}
        hint="Al menos 12 caracteres. Pasásela en privado: después la puede cambiar desde Cuenta."
      />
      <FormStatus state={state} />
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Creando…" : "Crear la cuenta"}
      </button>
    </form>
  );
}

export function EditUserForm({ user, isSelf }: { user: { id: string; displayName: string; role: Role }; isSelf: boolean }) {
  const [state, action, pending] = useActionState(updateUser, INITIAL_FORM_STATE);
  const id = useId();
  return (
    <form action={action} className="mt-3 space-y-4">
      <input type="hidden" name="userId" value={user.id} />
      <Field
        id={`${id}-name`}
        name="displayName"
        label="Nombre"
        autoComplete="off"
        required
        minLength={2}
        maxLength={60}
        defaultValue={state.values?.displayName ?? user.displayName}
      />
      {isSelf ? (
        <>
          <input type="hidden" name="role" value={user.role} />
          <p className="text-sm text-ink-soft">Sos {ROLE_LABEL[user.role].toLowerCase()}: tu rol solo lo puede cambiar otro dueño.</p>
        </>
      ) : (
        <RoleChoice defaultRole={state.values?.role ?? user.role} />
      )}
      <FormStatus state={state} />
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState(resetUserPassword, INITIAL_FORM_STATE);
  const id = useId();
  return (
    <form action={action} className="mt-3 space-y-4">
      <input type="hidden" name="userId" value={userId} />
      <PasswordFields
        idPrefix={id}
        hint="Al menos 12 caracteres. Se cierran sus sesiones y, si estaba bloqueada, se destraba."
      />
      <FormStatus state={state} />
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Guardando…" : "Guardar la contraseña nueva"}
      </button>
    </form>
  );
}

export function ActiveToggleForm({ userId, active, name }: { userId: string; active: boolean; name: string }) {
  const [state, action, pending] = useActionState(setUserActive, INITIAL_FORM_STATE);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (active && !window.confirm(`¿Desactivar la cuenta de ${name}? Se cierran sus sesiones.`)) event.preventDefault();
      }}
      className="space-y-2"
    >
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <button type="submit" className="btn-secondary" disabled={pending}>
        {active ? "Desactivar la cuenta" : "Reactivar la cuenta"}
      </button>
      <FormStatus state={state} />
    </form>
  );
}

export function CloseSessionForm({ sessionId, label }: { sessionId: string; label: string }) {
  const [state, action, pending] = useActionState(closeSession, INITIAL_FORM_STATE);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="sessionId" value={sessionId} />
      <button type="submit" className="btn-secondary" disabled={pending} aria-label={`Cerrar la sesión de ${label}`}>
        {pending ? "Cerrando…" : "Cerrar"}
      </button>
      <FormStatus state={state} />
    </form>
  );
}
