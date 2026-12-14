"use client";

import { useActionState } from "react";
import { saveProduct, type SaveProductState } from "@/lib/manual/actions";

/** Valores con coma decimal, listos para el formulario ("1234,50", "1,5"). */
export interface ProductFormDefaults {
  name: string;
  price: string;
  listPrice: string;
  stock: string;
  unit: "unidad" | "kg";
  active: boolean;
}

const INITIAL: SaveProductState = { status: "idle" };

interface FieldProps {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  hint?: string;
  error?: string;
  decimal?: boolean;
  className?: string;
}

function Field({ id, name, label, defaultValue, hint, error, decimal, className }: FieldProps) {
  const describedBy = [hint ? `${id}-ayuda` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-bold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        defaultValue={defaultValue}
        inputMode={decimal ? "decimal" : undefined}
        autoComplete="off"
        spellCheck={decimal ? false : undefined}
        className="field"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
      {hint && (
        <p id={`${id}-ayuda`} className="mt-1 text-sm text-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-bold text-alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default function ProductEditForm({ sku, defaults }: { sku: string; defaults: ProductFormDefaults }) {
  const [state, action, pending] = useActionState(saveProduct, INITIAL);
  // Si algo falló, se vuelve a mostrar lo que se escribió (React vacía el formulario al terminar).
  const values = state.status === "error" ? state.values : undefined;
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const id = (field: string) => `producto-${sku}-${field}`;

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={`Editar ${sku}`}>
      <input type="hidden" name="sku" value={sku} />
      <Field
        id={id("nombre")}
        name="name"
        label="Nombre"
        defaultValue={values?.name ?? defaults.name}
        error={errors.name ?? errors.sku}
        className="sm:col-span-2 lg:col-span-4"
      />
      <Field
        id={id("precio")}
        name="price"
        label="Precio"
        decimal
        defaultValue={values?.price ?? defaults.price}
        hint="Final, con IVA. Ej.: 1.234,50"
        error={errors.price}
      />
      <Field
        id={id("lista")}
        name="listPrice"
        label="Precio de lista (oferta)"
        decimal
        defaultValue={values?.listPrice ?? defaults.listPrice}
        hint="Opcional: se muestra tachado si es mayor al precio."
        error={errors.listPrice}
      />
      <Field
        id={id("stock")}
        name="stock"
        label="Stock"
        decimal
        defaultValue={values?.stock ?? defaults.stock}
        hint="En kilos si se vende a granel. Ej.: 2,5"
        error={errors.stock}
      />
      <div>
        <label htmlFor={id("unidad")} className="mb-1 block font-bold">
          Unidad
        </label>
        <select
          id={id("unidad")}
          name="unit"
          defaultValue={values?.unit ?? defaults.unit}
          className="field"
          aria-invalid={errors.unit ? true : undefined}
        >
          <option value="unidad">Por unidad</option>
          <option value="kg">Por kilo</option>
        </select>
        {errors.unit && <p className="mt-1 text-sm font-bold text-alert">{errors.unit}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
        <label className="inline-flex min-h-11 items-center gap-2 font-bold">
          <input
            type="checkbox"
            name="active"
            defaultChecked={values ? values.active === "on" : defaults.active}
            className="size-5 accent-olive"
          />
          Se vende en la web
        </label>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </button>
        {state.status === "saved" && (
          <p role="status" className="font-bold text-olive-dark">
            {state.message}
          </p>
        )}
        {state.status === "error" && (
          <p role="alert" className="font-bold text-alert">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
