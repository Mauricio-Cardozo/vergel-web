"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useCart } from "./CartProvider";
import type { CartQuote } from "@/lib/cart/schema";
import type { SiteSettings } from "@/lib/catalog/types";
import { findNeighborhood } from "@/lib/checkout/delivery-area";
import { customerSchemaFor, formatAddress, type Customer, type CustomerInput } from "@/lib/checkout/schema";
import { computeTotals } from "@/lib/checkout/totals";
import { formatPrice, whatsappUrl } from "@/lib/format";
import { LEGAL_PATHS, REVOCATION_DAYS } from "@/lib/legal/content";

interface Props {
  quote: CartQuote | null;
  settings: Pick<
    SiteSettings,
    | "whatsapp"
    | "deliveryArea"
    | "deliveryNeighborhoods"
    | "shippingCost"
    | "freeShippingThreshold"
    | "openingHours"
    | "address"
    | "businessName"
  >;
  /** El servidor dice si hay base y credenciales de Mercado Pago. */
  onlinePayment: boolean;
}

type Errors = Partial<Record<keyof CustomerInput, string>>;

const INITIAL: CustomerInput = {
  fullName: "",
  phone: "",
  deliveryMethod: "PICKUP",
  street: "",
  streetNumber: "",
  apartment: "",
  deliveryNeighborhood: "",
  confirmDeliveryArea: false,
  notes: "",
};

// Orden en pantalla: al validar, el foco va al primer campo con error.
const FIELD_ORDER: (keyof CustomerInput)[] = [
  "fullName",
  "phone",
  "deliveryMethod",
  "deliveryNeighborhood",
  "street",
  "streetNumber",
  "apartment",
  "confirmDeliveryArea",
  "notes",
];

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

export default function CheckoutForm({ quote, settings, onlinePayment }: Props) {
  const { lines } = useCart();
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [form, setForm] = useState<CustomerInput>(INITIAL);
  const [errors, setErrors] = useState<Errors>({});
  const base = useId();
  const id = (name: keyof CustomerInput) => `${base}-${name}`;

  const area = { name: settings.deliveryArea, neighborhoods: settings.deliveryNeighborhoods };

  const set = (name: keyof CustomerInput, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const inputProps = (name: keyof CustomerInput) => ({
    id: id(name),
    name,
    className: "field",
    value: (form[name] as string | undefined) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(name, e.target.value),
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${id(name)}-error` : undefined,
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPayError(null);
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    // La lista de barrios de acá es solo para avisar antes: el servidor valida con la suya.
    const parsed = customerSchemaFor(area).safeParse(form);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof CustomerInput;
        next[key] ??= issue.message;
      }
      setErrors(next);
      const first = FIELD_ORDER.find((name) => next[name]);
      if (first) document.getElementById(id(first))?.focus();
      return;
    }
    if (!quote) return;
    if (submitter?.value === "mercadopago") {
      void payOnline(parsed.data);
      return;
    }
    if (!settings.whatsapp) return;

    const c = parsed.data;
    const lines = quote.lines.map((l) => `• ${l.name}${l.presentation ? ` (${l.presentation})` : ""} x${l.quantity}: ${formatPrice(l.lineTotal)}`);
    const address = formatAddress(c);
    const neighborhood = address ? findNeighborhood(area.neighborhoods, c.deliveryNeighborhood) : null;
    const message = [
      `¡Hola! Soy ${c.fullName} y quiero hacer este pedido:`,
      "",
      ...lines,
      "",
      `Subtotal: ${formatPrice(quote.subtotal)}`,
      address ? `Envío a: ${address}` : "Lo paso a retirar por el local.",
      neighborhood ? `Barrio: ${neighborhood}` : null,
      c.notes ? `Nota: ${c.notes}` : null,
      "",
      "¿Me confirman disponibilidad? ¡Gracias!",
    ]
      .filter((l) => l !== null)
      .join("\n");

    window.open(whatsappUrl(settings.whatsapp, message), "_blank", "noopener,noreferrer");
  };

  const payOnline = async (customer: Customer) => {
    setPaying(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines, customer }),
      });
      const data = (await response.json().catch(() => ({}))) as { redirectUrl?: string; error?: string };
      if (response.ok && data.redirectUrl) {
        window.location.assign(data.redirectUrl);
        return;
      }
      setPayError(data.error ?? "No pudimos iniciar el pago. Probá de nuevo.");
    } catch {
      setPayError("No hay conexión. Probá de nuevo.");
    }
    setPaying(false);
  };

  const isDelivery = form.deliveryMethod === "DELIVERY";
  const totals = computeTotals({
    lines: quote?.lines ?? [],
    deliveryMethod: form.deliveryMethod,
    shippingCost: settings.shippingCost,
    freeShippingThreshold: settings.freeShippingThreshold,
  });
  const canPayOnline = onlinePayment && totals.shippingAvailable && (quote?.lines.length ?? 0) > 0;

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
            <p className="rounded-xl border-2 border-ink bg-mustard-soft p-3 text-sm">
              Solo hacemos envíos dentro de <strong>{area.name}</strong>.
            </p>
            {area.neighborhoods.length > 0 && (
              <Field
                id={id("deliveryNeighborhood")}
                label="Barrio"
                error={errors.deliveryNeighborhood}
                hint="Solo figuran los barrios donde hacemos envíos."
              >
                <select
                  {...inputProps("deliveryNeighborhood")}
                  required
                  aria-describedby={
                    errors.deliveryNeighborhood ? `${id("deliveryNeighborhood")}-error` : `${id("deliveryNeighborhood")}-hint`
                  }
                >
                  <option value="">Elegí tu barrio</option>
                  {area.neighborhoods.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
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
            <div>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 border-ink bg-paper p-3 has-[:checked]:bg-olive-soft">
                <input
                  type="checkbox"
                  id={id("confirmDeliveryArea")}
                  name="confirmDeliveryArea"
                  checked={form.confirmDeliveryArea === true}
                  onChange={(e) => set("confirmDeliveryArea", e.target.checked)}
                  required
                  aria-invalid={errors.confirmDeliveryArea ? true : undefined}
                  aria-describedby={errors.confirmDeliveryArea ? `${id("confirmDeliveryArea")}-error` : undefined}
                  className="mt-0.5 size-5 shrink-0 accent-olive"
                />
                <span>Confirmo que la dirección está dentro de {area.name}</span>
              </label>
              {errors.confirmDeliveryArea && (
                <p id={`${id("confirmDeliveryArea")}-error`} className="mt-1 text-sm font-bold text-alert">
                  {errors.confirmDeliveryArea}
                </p>
              )}
            </div>
            <p className="text-sm">
              ¿Tu dirección queda fuera de {area.name}?{" "}
              <button
                type="button"
                className="inline-flex min-h-11 items-center font-bold underline underline-offset-2"
                onClick={() => set("deliveryMethod", "PICKUP")}
              >
                Elegí retiro en el local
              </button>
            </p>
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
        <dl className="space-y-1">
          <div className="flex items-baseline justify-between">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatPrice(totals.subtotal)}</dd>
          </div>
          {isDelivery && (
            <div className="flex items-baseline justify-between">
              <dt>Envío</dt>
              <dd className="tabular-nums">
                {!totals.shippingAvailable ? "A coordinar" : totals.shippingCost === 0 ? "Gratis" : formatPrice(totals.shippingCost)}
              </dd>
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <dt className="font-bold">Total</dt>
            <dd className="text-2xl font-bold tabular-nums">{formatPrice(totals.total)}</dd>
          </div>
        </dl>
        {payError && (
          <p role="alert" className="rounded-xl border-2 border-alert bg-alert-soft p-3 text-sm font-bold text-alert">
            {payError}
          </p>
        )}
        {/* Información previa a la compra: el derecho de arrepentimiento va destacado (art. 1111 CCyC). */}
        <p className="text-sm">
          Al hacer el pedido aceptás los{" "}
          <Link href={LEGAL_PATHS.terms} target="_blank" className="font-bold underline">
            Términos y condiciones
          </Link>{" "}
          y la{" "}
          <Link href={LEGAL_PATHS.privacy} target="_blank" className="font-bold underline">
            Política de privacidad
          </Link>
          .{" "}
          <strong>
            Tenés {REVOCATION_DAYS} días corridos para arrepentirte de la compra, sin costo, con el{" "}
            <Link href={LEGAL_PATHS.revocation} target="_blank" className="underline">
              Botón de arrepentimiento
            </Link>
            .
          </strong>
        </p>
        {canPayOnline && (
          <button type="submit" name="intent" value="mercadopago" className="btn-primary w-full" disabled={paying}>
            {paying ? "Abriendo Mercado Pago…" : "Pagar con Mercado Pago"}
          </button>
        )}
        {settings.whatsapp ? (
          <button
            type="submit"
            name="intent"
            value="whatsapp"
            className={canPayOnline ? "btn-secondary w-full" : "btn-primary w-full"}
            disabled={paying}
          >
            {canPayOnline ? "Prefiero pedir por WhatsApp" : "Enviar pedido por WhatsApp"}
          </button>
        ) : (
          !canPayOnline && <p className="text-sm text-alert">Todavía no cargamos el WhatsApp del local.</p>
        )}
        <p className="text-center text-sm text-ink-soft">
          {canPayOnline
            ? "Apartamos el stock por 30 minutos mientras pagás."
            : "Te confirmamos disponibilidad y forma de pago por WhatsApp."}
        </p>
      </footer>
    </form>
  );
}
