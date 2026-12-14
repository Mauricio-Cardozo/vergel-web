"use client";

import { useActionState } from "react";
import { Field, FormStatus } from "@/components/admin/FormFields";
import { setupFirstAccount } from "@/lib/admin/actions";
import { INITIAL_FORM_STATE } from "@/lib/admin/form-state";

export default function SetupForm() {
  const [state, action, pending] = useActionState(setupFirstAccount, INITIAL_FORM_STATE);
  return (
    <form action={action} className="mt-4 space-y-4">
      <Field
        id="setup-key"
        name="setupKey"
        type="password"
        label="Clave de instalación"
        hint="Es ADMIN_PASSWORD, la que está configurada en el servidor."
        autoComplete="off"
        required
        maxLength={200}
      />
      <Field
        id="setup-username"
        name="username"
        label="Tu usuario"
        hint="De 3 a 32 caracteres: letras sin acentos, números, punto, guion o guion bajo."
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        minLength={3}
        maxLength={32}
        defaultValue={state.values?.username}
      />
      <Field
        id="setup-name"
        name="displayName"
        label="Tu nombre"
        hint="Así te ven los demás en el panel."
        autoComplete="name"
        required
        minLength={2}
        maxLength={60}
        defaultValue={state.values?.displayName}
      />
      <Field
        id="setup-password"
        name="password"
        type="password"
        label="Contraseña"
        hint="Al menos 12 caracteres. Una frase larga es más fácil de recordar."
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={200}
      />
      <Field
        id="setup-confirm"
        name="confirm"
        type="password"
        label="Repetí la contraseña"
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={200}
      />
      <FormStatus state={state} />
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Creando…" : "Crear la cuenta y entrar"}
      </button>
    </form>
  );
}
