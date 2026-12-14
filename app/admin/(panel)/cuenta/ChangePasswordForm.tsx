"use client";

import { useActionState } from "react";
import { Field, FormStatus } from "@/components/admin/FormFields";
import { changePassword } from "@/lib/admin/actions";
import { INITIAL_FORM_STATE } from "@/lib/admin/form-state";

export default function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, INITIAL_FORM_STATE);
  return (
    <form action={action} className="mt-4 space-y-4">
      <Field
        id="account-current"
        name="currentPassword"
        type="password"
        label="Contraseña actual"
        autoComplete="current-password"
        required
        maxLength={200}
      />
      <Field
        id="account-password"
        name="password"
        type="password"
        label="Contraseña nueva"
        hint="Al menos 12 caracteres."
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={200}
      />
      <Field
        id="account-confirm"
        name="confirm"
        type="password"
        label="Repetí la contraseña nueva"
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={200}
      />
      <FormStatus state={state} />
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Guardando…" : "Cambiar la contraseña"}
      </button>
    </form>
  );
}
