"use client";

import { useActionState } from "react";
import { applyImport, type ImportFormState } from "@/lib/manual/actions";

const INITIAL: ImportFormState = { error: null };

interface Props {
  batchId: string;
  changeCount: number;
  warningCount: number;
}

export default function ImportApplyForm({ batchId, changeCount, warningCount }: Props) {
  const [state, action, pending] = useActionState(applyImport, INITIAL);

  return (
    <form action={action} className="card mt-6 grid gap-4 p-5" aria-label="Aplicar importación">
      <input type="hidden" name="lote" value={batchId} />
      {warningCount > 0 && (
        <label className="flex items-start gap-2">
          <input type="checkbox" name="confirmar" required className="mt-1" />
          <span>
            Revisé los {warningCount === 1 ? "avisos" : `${warningCount} avisos`} (precios en 0 o que cambian más de 50 %)
            y quiero aplicar igual.
          </span>
        </label>
      )}
      {state.error && (
        <p role="alert" className="font-bold text-alert">
          {state.error}
        </p>
      )}
      <div>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Aplicando…" : `Aplicar cambios (${changeCount})`}
        </button>
      </div>
    </form>
  );
}
