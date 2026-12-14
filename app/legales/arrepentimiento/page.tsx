import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { Prose } from "@/components/legal/LegalPage";
import RevocationForm from "@/components/legal/RevocationForm";
import { getSiteSettings } from "@/lib/catalog";
import { LEGAL_PATHS, REVOCATION_DAYS } from "@/lib/legal/content";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Botón de arrepentimiento",
  description: `Arrepentite de tu compra dentro de los ${REVOCATION_DAYS} días corridos, sin registrarte y sin costo.`,
};

export default async function RevocationPage() {
  const s = await getSiteSettings();
  return (
    <LegalPage
      current="revocation"
      title="Botón de arrepentimiento"
      intro={
        <p>
          Si compraste por la web o por WhatsApp, tenés <strong>{REVOCATION_DAYS} días corridos</strong> desde que
          recibiste el producto (o desde la compra, lo que pase último) para arrepentirte. No tenés que explicar por
          qué, no necesitás registrarte y no te cuesta nada.
        </p>
      }
    >
      <RevocationForm />
      <Prose>
        <h2>Qué pasa después</h2>
        <ol>
          <li>Te mostramos un código de seguimiento apenas mandás el formulario.</li>
          <li>Dentro de las 24 horas te contactamos por el medio que nos dejaste para coordinar la devolución.</li>
          <li>Los gastos de devolución corren por cuenta de {s.businessName}.</li>
          <li>Te devolvemos lo que pagaste por el mismo medio de pago.</li>
        </ol>
        <p>Para cuidar tus datos, podemos pedirte que confirmes que la compra es tuya.</p>
        <h2>Cuándo no corresponde</h2>
        <p>
          Productos perecederos, productos que ya usaste o consumiste, los que por su naturaleza no se pueden devolver o
          se deterioran rápido, y las compras para revender o para usar en un negocio. Más detalle en los{" "}
          <Link href={`${LEGAL_PATHS.terms}`}>Términos y condiciones</Link>.
        </p>
      </Prose>
    </LegalPage>
  );
}
