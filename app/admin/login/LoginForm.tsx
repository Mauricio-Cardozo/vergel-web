"use client";

import { useActionState } from "react";
import { login, type LoginState } from "@/lib/admin/actions";

const INITIAL: LoginState = { error: null };

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, INITIAL);
  return (
    <form action={action} className="mt-4 space-y-4">
      <div>
        <label htmlFor="password" className="mb-1 block font-bold">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="field"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "login-error" : undefined}
        />
        {state.error && (
          <p id="login-error" role="alert" className="mt-1 text-sm font-bold text-alert">
            {state.error}
          </p>
        )}
      </div>
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
