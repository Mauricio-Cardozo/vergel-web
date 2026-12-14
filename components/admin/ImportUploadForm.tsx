"use client";

import { useActionState, useState } from "react";
import { previewImport, type ImportFormState } from "@/lib/manual/actions";

const INITIAL: ImportFormState = { error: null };
/** El mismo límite que revisa el servidor; acá solo evita subir de balde un archivo grande. */
const MAX_BYTES = 1_000_000;

export default function ImportUploadForm() {
  const [state, action, pending] = useActionState(previewImport, INITIAL);
  const [localError, setLocalError] = useState<string | null>(null);
  const error = localError ?? state.error;

  return (
    <form
      action={action}
      className="card mt-6 grid gap-4 p-5"
      aria-label="Subir archivo CSV"
      onSubmit={(event) => {
        const file = (event.currentTarget.elements.namedItem("archivo") as HTMLInputElement | null)?.files?.[0];
        if (file && file.size > MAX_BYTES) {
          event.preventDefault();
          setLocalError("El archivo pesa más de 1 MB. Dividilo en partes.");
        } else {
          setLocalError(null);
        }
      }}
    >
      <div>
        <label htmlFor="archivo-csv" className="mb-1 block font-bold">
          Archivo CSV
        </label>
        <input
          id="archivo-csv"
          name="archivo"
          type="file"
          accept=".csv,text/csv"
          required
          className="field"
          aria-describedby="archivo-csv-ayuda"
          aria-invalid={error ? true : undefined}
        />
        <p id="archivo-csv-ayuda" className="mt-1 text-sm text-ink-soft">
          Hasta 1 MB y 5000 filas. En Excel: Archivo → Guardar como → CSV UTF-8.
        </p>
      </div>
      {error && (
        <p role="alert" className="font-bold text-alert">
          {error}
        </p>
      )}
      <div>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Revisando…" : "Ver vista previa"}
        </button>
      </div>
    </form>
  );
}
