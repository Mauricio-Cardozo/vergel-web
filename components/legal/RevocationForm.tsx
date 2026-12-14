"use client";

import Link from "next/link";
import { useState } from "react";
import { LEGAL_PATHS } from "@/lib/legal/content";
import { REVOCATION_MESSAGE_MAX, revocationRequestSchema, type RevocationFormValues } from "@/lib/revocation/schema";

type Field = keyof RevocationFormValues;
type Values = {
  orderNumber: string;
  name: string;
  contact: string;
  message: string;
};

const INITIAL: Values = { orderNumber: "", name: "", contact: "", message: "" };
const FIELD_ORDER: Field[] = ["orderNumber", "name", "contact", "message"];

export default function RevocationForm() {
  const [values, setValues] = useState<Values>(INITIAL);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [code, setCode] = useState<string | null>(null);

  const set = (field: Field) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = revocationRequestSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as Field;
        next[field] ??= issue.message;
      }
      setErrors(next);
      const first = FIELD_ORDER.find((f) => next[f]);
      if (first) document.getElementById(`arr-${first}`)?.focus();
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/arrepentimiento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await response.json().catch(() => null)) as {
        code?: string;
      } | null;
      if (!response.ok || !data?.code) throw new Error(String(response.status));
      setCode(data.code);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  if (code) {
    return (
      <div role="status" className="mt-6 rounded-xl border-2 border-ink bg-olive-soft p-6">
        <h2 className="text-3xl">Recibimos tu pedido de arrepentimiento</h2>
        <p className="mt-3">Tu código de seguimiento es:</p>
        <p className="mt-2 font-mono text-4xl font-bold tracking-widest">{code}</p>
        <p className="mt-3">
          Anotalo o sacale una captura. Te contactamos dentro de las 24 horas para coordinar la devolución, que no te
          cuesta nada.
        </p>
      </div>
    );
  }

  const fieldProps = (field: Field) => ({
    id: `arr-${field}`,
    value: values[field],
    onChange: set(field),
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `arr-${field}-error` : undefined,
    className: "field mt-1 w-full",
  });
  const error = (field: Field) =>
    errors[field] && (
      <p id={`arr-${field}-error`} className="mt-1 text-sm font-bold text-alert">
        {errors[field]}
      </p>
    );

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4">
      <div>
        <label htmlFor="arr-orderNumber" className="font-bold">
          Número de pedido <span className="font-normal text-ink-soft">(si lo tenés)</span>
        </label>
        <input {...fieldProps("orderNumber")} inputMode="numeric" autoComplete="off" placeholder="Por ejemplo, 125" />
        {error("orderNumber")}
      </div>
      <div>
        <label htmlFor="arr-name" className="font-bold">
          Nombre y apellido
        </label>
        <input {...fieldProps("name")} autoComplete="name" required maxLength={80} />
        {error("name")}
      </div>
      <div>
        <label htmlFor="arr-contact" className="font-bold">
          Teléfono o correo
        </label>
        <input {...fieldProps("contact")} autoComplete="on" required maxLength={120} />
        {error("contact")}
      </div>
      <div>
        <label htmlFor="arr-message" className="font-bold">
          Comentario <span className="font-normal text-ink-soft">(opcional)</span>
        </label>
        <textarea {...fieldProps("message")} rows={3} maxLength={REVOCATION_MESSAGE_MAX} />
        {error("message")}
      </div>
      <p className="text-sm text-ink-soft">
        Usamos estos datos solo para gestionar tu arrepentimiento. Más info en la{" "}
        <Link href={LEGAL_PATHS.privacy} className="font-bold underline">
          política de privacidad
        </Link>
        .
      </p>
      {status === "error" && (
        <p role="alert" className="rounded-xl border-2 border-alert bg-alert-soft p-3 font-bold text-alert">
          No pudimos enviar tu pedido. Probá de nuevo en unos minutos o escribinos por WhatsApp.
        </p>
      )}
      <button type="submit" className="btn-primary" disabled={status === "sending"}>
        {status === "sending" ? "Enviando…" : "Enviar pedido de arrepentimiento"}
      </button>
    </form>
  );
}
