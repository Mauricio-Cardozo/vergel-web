"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Minus, Plus, Trash2, X } from "lucide-react";
import Otter from "@/components/brand/Otter";
import type { SiteSettings } from "@/lib/catalog/types";
import { formatPrice } from "@/lib/format";
import { useCart } from "./CartProvider";
import CheckoutForm from "./CheckoutForm";
import { useCartQuote } from "./useCartQuote";

interface Props {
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
  onlinePayment: boolean;
}

export default function CartDrawer({ settings, onlinePayment }: Props) {
  const { lines, isOpen, close, setQuantity, remove } = useCart();
  const [step, setStep] = useState<"cart" | "checkout">("cart");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { status, quote } = useCartQuote(lines, isOpen);

  // <dialog> nativo: atrapa el foco, cierra con Esc y devuelve el foco al botón que lo abrió.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  const handleClose = () => {
    setStep("cart");
    close();
  };

  const threshold = quote?.freeShippingThreshold ?? null;
  const subtotal = quote?.subtotal ?? 0;
  const missing = threshold !== null ? Math.max(0, threshold - subtotal) : null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-md border-l-2 border-ink bg-kraft p-0 text-ink backdrop:bg-ink/50"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b-2 border-ink bg-paper px-4 py-3">
          <h2 id={titleId} className="text-3xl">
            {step === "cart" ? "Tu carrito" : "Datos del pedido"}
          </h2>
          <div className="flex items-center gap-2">
            {step === "checkout" && (
              <button type="button" className="btn-secondary" onClick={() => setStep("cart")}>
                Volver
              </button>
            )}
            <button type="button" className="btn-icon" onClick={handleClose} aria-label="Cerrar carrito">
              <X size={20} aria-hidden />
            </button>
          </div>
        </header>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <Otter className="h-40 w-auto" />
            <p className="text-3xl font-hand">Tu carrito está vacío</p>
            <p className="text-ink-soft">Agregá lo que te guste y armamos tu pedido.</p>
            <button type="button" className="btn-primary" onClick={handleClose}>
              Ver productos
            </button>
          </div>
        ) : step === "cart" ? (
          <>
            <div className="flex-1 overflow-y-auto p-4" aria-busy={status === "loading"}>
              {status === "error" && (
                <p role="alert" className="mb-3 rounded-xl border-2 border-alert bg-alert-soft p-3 text-alert">
                  No pudimos actualizar los precios. Revisá tu conexión y volvé a abrir el carrito.
                </p>
              )}
              {quote && !quote.confirmed && (
                <p className="mb-3 rounded-xl border-2 border-ink bg-mustard-soft p-3 text-sm">
                  Algunos precios o el stock están <strong>a confirmar</strong>: te avisamos si algo cambia.
                </p>
              )}
              {quote && quote.unavailable.length > 0 && (
                <p className="mb-3 rounded-xl border-2 border-ink bg-paper p-3 text-sm">
                  Sacamos {quote.unavailable.length === 1 ? "un producto que ya no está" : "productos que ya no están"}{" "}
                  disponible{quote.unavailable.length === 1 ? "" : "s"}.
                </p>
              )}
              <ul className="space-y-3">
                {(quote?.lines ?? []).map((line) => (
                  <li key={line.sku} className="card flex gap-3 p-3">
                    <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border-2 border-ink bg-kraft">
                      {line.image && (
                        <Image src={line.image.url} alt="" fill sizes="80px" className="object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/producto/${line.slug}`}
                        onClick={handleClose}
                        className="font-bold underline-offset-2 hover:underline"
                      >
                        {line.name}
                      </Link>
                      {line.presentation && <p className="text-sm text-ink-soft">{line.presentation}</p>}
                      {line.quantity < line.requestedQuantity && (
                        <p className="text-sm text-alert">Solo quedan {line.maxQuantity}.</p>
                      )}
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => setQuantity(line.sku, line.quantity - 1)}
                          aria-label={`Sacar uno de ${line.name}`}
                        >
                          <Minus size={18} aria-hidden />
                        </button>
                        <span className="w-8 text-center font-bold tabular-nums" aria-live="polite">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => setQuantity(line.sku, line.quantity + 1)}
                          disabled={line.quantity >= line.maxQuantity}
                          aria-label={`Agregar uno de ${line.name}`}
                        >
                          <Plus size={18} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="btn-icon ml-auto"
                          onClick={() => remove(line.sku)}
                          aria-label={`Quitar ${line.name} del carrito`}
                        >
                          <Trash2 size={18} aria-hidden />
                        </button>
                      </div>
                    </div>
                    <p className="self-start font-bold tabular-nums">{formatPrice(line.lineTotal)}</p>
                  </li>
                ))}
              </ul>
            </div>

            <footer className="space-y-3 border-t-2 border-ink bg-paper p-4">
              {missing !== null && (
                <p className="text-sm">
                  {missing === 0
                    ? "¡Tenés envío gratis!"
                    : `Te faltan ${formatPrice(missing)} para el envío gratis.`}
                </p>
              )}
              <div className="flex items-baseline justify-between">
                <span>Subtotal</span>
                <span className="text-2xl font-bold tabular-nums">{formatPrice(subtotal)}</span>
              </div>
              <button
                type="button"
                className="btn-primary w-full"
                disabled={!quote || quote.lines.length === 0 || status === "loading"}
                onClick={() => setStep("checkout")}
              >
                Seguir con el pedido
              </button>
            </footer>
          </>
        ) : (
          <CheckoutForm quote={quote} settings={settings} onlinePayment={onlinePayment} />
        )}
      </div>
    </dialog>
  );
}
