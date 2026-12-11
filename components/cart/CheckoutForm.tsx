"use client";

import { useId, useState } from "react";
import type { CartQuote } from "@/lib/cart/schema";
import type { SiteSettings } from "@/lib/catalog/types";
import { customerSchema, formatAddress, type CustomerInput } from "@/lib/checkout/schema";
import { formatPrice, whatsappUrl } from "@/lib/format";

interface Props {
  quote: CartQuote | null;
  settings: Pick<SiteSettings, "whatsapp" | "shippingZone" | "openingHours" | "address" | "businessName">;
}

type Errors = Partial<Record<keyof CustomerInput, string>>;

const INITIAL: CustomerInput = {
  fullName: "",
  phone: "",
  deliveryMethod: "PICKUP",
  street: "",
  streetNumber: "",
  apartment: "",
  notes: "",
};

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-bold">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-ink-soft">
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

export default function CheckoutForm({ quote, settings }: Props) {
  const [form, setForm] = useState<CustomerInput>(INITIAL);
  const [errors, setErrors] = useState<Errors>({});
  const base = useId();
  const id = (name: keyof CustomerInput) => `${base}-${name}`;

  const set = (name: keyof CustomerInput, value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const inputProps = (name: keyof CustomerInput) => ({
    id: id(name),
    name,
    className: "field",
    value: (form[name] as string | undefined) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(name, e.target.value),
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${id(name)}-error` : undefined,
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = customerSchema.safeParse(form);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof CustomerInput;
        next[key] ??= issue.message;
      }
      setErrors(next);
      const first = Object.keys(next)[0] as keyof CustomerInput | undefined;
      if (first) document.getElementById(id(first))?.focus();
      return;
    }
    if (!quote || !settings.whatsapp) return;

    const c = parsed.data;
    const lines = quote.lines.map((l) => `• ${l.name}${l.presentation ? ` (${l.presentation})` : ""} x${l.quantity}: ${formatPrice(l.lineTotal)}`);
    const address = formatAddress(c);
    const message = [
      `¡Hola! Soy ${c.fullName} y quiero hacer este pedido:`,
      "",
      ...lines,
      "",
      `Subtotal: ${formatPrice(quote.subtotal)}`,
      address ? `Envío a: ${address}` : "Lo paso a retirar por el local.",
      c.notes ? `Nota: ${c.notes}` : null,
      "",
      "¿Me confirman disponibilidad? ¡Gracias!",
    ]
      .filter((l) => l !== null)
      .join("\n");

    window.open(whatsappUrl(settings.whatsapp, message), "_blank", "noopener,noreferrer");
  };

  const isDelivery = form.deliveryMethod === "DELIVERY";

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <Field id={id("fullName")} label="Nombre y apellido" error={errors.fullName}>
          <input {...inputProps("fullName")} autoComplete="name" />
        </Field>
        <Field id={id("phone")} label="Teléfono" error={errors.phone} hint="Para avisarte cuando esté listo.">
          <input {...inputProps("phone")} type="tel" inputMode="tel" autoComplete="tel" />
        </Field>

        <fieldset>
          <legend className="mb-2 font-bold">¿Cómo lo recibís?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["PICKUP", "Lo retiro en el local"],
                ["DELIVERY", "Envío a domicilio"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 border-ink bg-paper p-3 has-[:checked]:bg-olive-soft"
              >
                <input
                  type="radio"
                  name="deliveryMethod"
                  value={value}
                  checked={form.deliveryMethod === value}
                  onChange={() => set("deliveryMethod", value)}
                  className="size-5 accent-olive"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {isDelivery ? (
          <div className="space-y-3">
            {settings.shippingZone && (
              <p className="text-sm text-ink-soft">Hacemos envíos en {settings.shippingZone}.</p>
            )}
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Field id={id("street")} label="Calle" error={errors.street}>
                  <input {...inputProps("street")} autoComplete="address-line1" />
                </Field>
              </div>
              <Field id={id("streetNumber")} label="Altura" error={errors.streetNumber}>
                <input {...inputProps("streetNumber")} inputMode="numeric" />
              </Field>
            </div>
            <Field id={id("apartment")} label="Piso y depto (opcional)" error={errors.apartment}>
              <input {...inputProps("apartment")} autoComplete="address-line2" />
            </Field>
          </div>
        ) : (
          settings.address && (
            <p className="rounded-xl border-2 border-ink bg-paper p-3 text-sm">
              Te esperamos en {settings.address}.
              {settings.openingHours.length > 0 && (
                <>
                  {" "}
                  Horarios:{" "}
                  {settings.openingHours.map((h) => `${h.days}: ${h.hours}`).join(" · ")}.
                </>
              )}
            </p>
          )
        )}

        <Field id={id("notes")} label="Algo más que quieras contarnos (opcional)" error={errors.notes}>
          <textarea {...inputProps("notes")} rows={3} />
        </Field>
      </div>

      <footer className="space-y-3 border-t-2 border-ink bg-paper p-4">
        <div className="flex items-baseline justify-between">
          <span>Subtotal</span>
          <span className="text-2xl font-bold tabular-nums">{formatPrice(quote?.subtotal ?? 0)}</span>
        </div>
        {settings.whatsapp ? (
          <button type="submit" className="btn-primary w-full">
            Enviar pedido por WhatsApp
          </button>
        ) : (
          <p className="text-sm text-alert">Todavía no cargamos el WhatsApp del local.</p>
        )}
        <p className="text-center text-sm text-ink-soft">Te confirmamos disponibilidad y forma de pago por WhatsApp.</p>
      </footer>
    </form>
  );
}
