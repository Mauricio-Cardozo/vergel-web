"use client";

import { useActionState } from "react";
import { Field, FormStatus } from "@/components/admin/FormFields";
import { login } from "@/lib/admin/actions";
import { INITIAL_FORM_STATE } from "@/lib/admin/form-state";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, INITIAL_FORM_STATE);
  return (
    <form action={action} className="mt-4 space-y-4">
      <Field
        id="login-username"
        name="username"
        label="Usuario"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={64}
        defaultValue={state.values?.username}
      />
      <Field
        id="login-password"
        name="password"
        type="password"
        label="Contraseña"
        autoComplete="current-password"
        required
        maxLength={200}
      />
      <FormStatus state={state} />
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
