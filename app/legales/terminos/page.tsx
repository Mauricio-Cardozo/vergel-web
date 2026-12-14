import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { Prose } from "@/components/legal/LegalPage";
import LegalValue from "@/components/legal/LegalValue";
import SellerData from "@/components/legal/SellerData";
import { getSiteSettings } from "@/lib/catalog";
import { formatPrice, whatsappUrl } from "@/lib/format";
import { CONSUMER_COMPLAINTS_URL, LEGAL_PATHS, REVOCATION_DAYS } from "@/lib/legal/content";
import { RESERVATION_MINUTES } from "@/lib/orders/create";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Condiciones de compra en la tienda online de Vergel: precios, pagos, entregas y arrepentimiento.",
};

export default async function TermsPage() {
  const s = await getSiteSettings();
  return (
    <LegalPage
      current="terms"
      title="Términos y condiciones"
      intro={
        <p>
          Estas condiciones valen para las compras que hacés en este sitio, pagando con Mercado Pago o mandando el
          pedido por WhatsApp. Las escribimos simples; si algo no queda claro, escribinos.
        </p>
      }
    >
      <Prose>
        <h2 id="vendedor">Quién vende</h2>
        <SellerData settings={s} />

        <h2>Precios</h2>
        <ul>
          <li>Los precios están en pesos argentinos y son precios finales: incluyen el IVA.</li>
          <li>Vale el precio que ves al confirmar el pedido.</li>
          <li>Si pedís por WhatsApp, te confirmamos precio y disponibilidad antes de cobrarte.</li>
        </ul>

        <h2>Stock</h2>
        <ul>
          <li>
            Los productos están sujetos a disponibilidad. Si no podemos confirmar el stock en el momento, lo marcamos “a
            confirmar”.
          </li>
          <li>
            Cuando pagás con Mercado Pago, apartamos los productos por {RESERVATION_MINUTES} minutos. Si el pago no se completa en ese
            plazo, el pedido vence y los productos se liberan.
          </li>
          <li>
            Si después de pagar no podemos entregarte algo, te avisamos y te devolvemos ese importe o, si preferís, lo
            cambiamos por otro producto.
          </li>
        </ul>

        <h2>Formas de pago</h2>
        <ul>
          <li>
            Online con Mercado Pago, con los medios que te ofrezca al pagar. No se aceptan pagos en efectivo en puntos
            de pago.
          </li>
          <li>
            La compra queda confirmada cuando Mercado Pago aprueba el pago. Nosotros no vemos ni guardamos los datos de
            tu tarjeta.
          </li>
          <li>Si pedís por WhatsApp, coordinamos la forma de pago con vos.</li>
        </ul>

        <h2>Entrega</h2>
        <ul>
          <li>
            <strong>Retiro en el local:</strong>{" "}
            <LegalValue value={s.address ? [s.address, s.city].filter(Boolean).join(", ") : null} />
            {s.openingHours.length > 0 && <> ({s.openingHours.map((h) => `${h.days}: ${h.hours}`).join(" · ")})</>}. Te
            avisamos cuando esté listo.
          </li>
          <li>
            <strong>Envío a domicilio:</strong> solo dentro de {s.deliveryArea}
            {s.deliveryNeighborhoods.length > 0 && <>, a estos barrios: {s.deliveryNeighborhoods.join(", ")}</>}. Al
            pedir, confirmás que la dirección está dentro de esa zona. Si queda afuera, podés retirar en el local.
          </li>
          <li>
            Costo del envío: {s.shippingCost !== null ? formatPrice(s.shippingCost) : "se coordina por WhatsApp"}
            {s.freeShippingThreshold !== null && <>; gratis en compras desde {formatPrice(s.freeShippingThreshold)}</>}.
          </li>
          <li>El día y el horario de entrega los coordinamos con vos por WhatsApp.</li>
        </ul>

        <h2>Derecho de arrepentimiento</h2>
        <p>
          Tenés <strong>{REVOCATION_DAYS} días corridos</strong> para arrepentirte de una compra hecha a distancia (por
          la web o por WhatsApp), contados desde que recibís el producto o desde la compra, lo que pase último. Si el
          plazo vence en un día inhábil, se extiende al siguiente día hábil. No tenés que explicar por qué y no te
          cuesta nada: los gastos de devolución son nuestros, y te devolvemos lo que pagaste (si pagaste con Mercado
          Pago, por Mercado Pago).
        </p>
        <p>
          Usá el <Link href={LEGAL_PATHS.revocation}>Botón de arrepentimiento</Link>: no necesitás registrarte y te
          damos un código de seguimiento en el momento.
        </p>
        <p>No corresponde en estos casos:</p>
        <ul>
          <li>Productos perecederos.</li>
          <li>Productos que ya usaste o consumiste.</li>
          <li>Productos que por su naturaleza no se pueden devolver o se deterioran rápido.</li>
          <li>Compras para revender o para usar en un negocio.</li>
        </ul>

        <h2>Productos en mal estado o distintos de lo pedido</h2>
        <p>
          Revisá el pedido al recibirlo. Si algo llega dañado, vencido o no es lo que pediste, escribinos y lo
          resolvemos: te lo cambiamos o te devolvemos el dinero. Los productos que no se consumen (por ejemplo, un
          utensilio) tienen la garantía legal de seis meses desde la entrega. Nada de esto limita los derechos que te da
          la Ley 24.240 de Defensa del Consumidor.
        </p>

        <h2>Consultas y reclamos</h2>
        <p>
          Atención al cliente de {s.businessName}:{" "}
          {s.whatsapp ? (
            <a href={whatsappUrl(s.whatsapp)} target="_blank" rel="noopener noreferrer">
              WhatsApp +{s.whatsapp}
            </a>
          ) : (
            <LegalValue value={null} />
          )}{" "}
          y correo {s.email ? <a href={`mailto:${s.email}`}>{s.email}</a> : <LegalValue value={null} />}
          {s.openingHours.length > 0 && <>, en el horario del local</>}.
        </p>
        <p>
          Si no resolvimos tu reclamo, podés iniciarlo ante{" "}
          <a href={CONSUMER_COMPLAINTS_URL} target="_blank" rel="noopener noreferrer">
            Defensa del Consumidor
          </a>
          .
        </p>

        <h2>Ley aplicable y jurisdicción</h2>
        <p>
          Se aplican las leyes de la República Argentina, en especial la Ley 24.240 de Defensa del Consumidor y el
          Código Civil y Comercial. Los conflictos se resuelven ante los tribunales del lugar donde recibiste o debías
          recibir el pedido (art. 1109 del Código Civil y Comercial): como solo entregamos en {s.deliveryArea} o en el
          local, son los tribunales ordinarios de la ciudad de Corrientes. Esto no impide que hagas un reclamo ante
          Defensa del Consumidor.
        </p>

        <h2>Cambios</h2>
        <p>
          Podemos actualizar estas condiciones. Para tu compra vale la versión publicada el día que hiciste el pedido.
        </p>
      </Prose>
    </LegalPage>
  );
}
