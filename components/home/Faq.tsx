import Link from "next/link";
import type { SiteSettings } from "@/lib/catalog/types";
import { formatPrice } from "@/lib/format";
import { LEGAL_PATHS, REVOCATION_DAYS } from "@/lib/legal/content";

export default function Faq({ settings }: { settings: SiteSettings }) {
  const items: { q: string; a: React.ReactNode }[] = [
    {
      q: "¿Cómo compro?",
      a: "Agregá los productos al carrito, completá tus datos y mandanos el pedido por WhatsApp. Te confirmamos disponibilidad y cómo pagar.",
    },
    {
      q: "¿Hacen envíos?",
      a: `Sí, pero solo dentro de ${settings.deliveryArea}${
        settings.deliveryNeighborhoods.length > 0 ? `, a estos barrios: ${settings.deliveryNeighborhoods.join(", ")}` : ""
      }. Si estás fuera de esa zona, podés retirar tu pedido en el local.${
        settings.freeShippingThreshold !== null
          ? ` El envío es gratis en compras desde ${formatPrice(settings.freeShippingThreshold)}.`
          : ""
      }`,
    },
    {
      q: "¿Puedo retirar en el local?",
      a: settings.address
        ? `Sí, pasá por ${settings.address}${settings.city ? `, ${settings.city}` : ""}. Te avisamos cuando esté listo.`
        : "Sí, te avisamos cuando esté listo para retirar.",
    },
    {
      q: "¿Qué hacen con mis datos?",
      a: (
        <>
          Usamos tu nombre, teléfono y dirección solo para preparar, cobrar y entregar tu pedido. No los vendemos ni los
          usamos para publicidad; solo pasan por los servicios que necesitamos para eso, como Mercado Pago si pagás
          online. Más detalle en la{" "}
          <Link href={LEGAL_PATHS.privacy} className="font-bold underline">
            política de privacidad
          </Link>
          .
        </>
      ),
    },
    {
      q: "¿Me puedo arrepentir de una compra?",
      a: (
        <>
          Sí, tenés {REVOCATION_DAYS} días corridos desde que recibís el pedido, sin costo. Usá el{" "}
          <Link href={LEGAL_PATHS.revocation} className="font-bold underline">
            Botón de arrepentimiento
          </Link>
          . No corresponde para productos perecederos o que ya abriste o consumiste.
        </>
      ),
    },
  ];

  return (
    <section aria-labelledby="faq-titulo" className="mx-auto max-w-3xl px-4 py-12">
      <h2 id="faq-titulo" className="text-5xl">
        Preguntas frecuentes
      </h2>
      <div className="card mt-6 divide-y-2 divide-ink">
        {items.map((item) => (
          <details key={item.q} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-4 font-bold">
              {item.q}
              <span aria-hidden className="text-2xl transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="px-4 pb-4">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
