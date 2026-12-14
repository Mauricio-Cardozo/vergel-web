import type { InputHTMLAttributes } from "react";
import type { FormState } from "@/lib/admin/form-state";

// Piezas de los formularios del panel: campo con etiqueta y mensajes de resultado.

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  name: string;
  label: string;
  hint?: string;
}

export function Field({ id, label, hint, ...input }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-bold">
        {label}
      </label>
      <input id={id} className="field" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Error (se anuncia en el momento) o confirmación (se anuncia sin interrumpir). */
export function FormStatus({ state }: { state: FormState }) {
  return (
    <>
      {state.error && (
        <p role="alert" className="rounded-xl border-2 border-alert bg-alert-soft p-3 text-sm font-bold text-alert">
          {state.error}
        </p>
      )}
      <div aria-live="polite">
        {!state.error && state.message && (
          <p className="rounded-xl border-2 border-ink bg-olive-soft p-3 text-sm font-bold">{state.message}</p>
        )}
      </div>
    </>
  );
}
