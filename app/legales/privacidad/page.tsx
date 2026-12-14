import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { Prose } from "@/components/legal/LegalPage";
import LegalValue from "@/components/legal/LegalValue";
import SellerData from "@/components/legal/SellerData";
import { getSiteSettings } from "@/lib/catalog";
import { whatsappUrl } from "@/lib/format";
import { AAIP_LEGEND, AAIP_URL, LEGAL_PATHS, MERCADO_PAGO_PRIVACY_URL } from "@/lib/legal/content";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Qué datos personales junta Vergel, para qué los usa y cómo ejercer tus derechos (Ley 25.326).",
};

export default async function PrivacyPage() {
  const s = await getSiteSettings();
  const contact = (
    <>
      {s.email ? <a href={`mailto:${s.email}`}>{s.email}</a> : <LegalValue value={null} />}
      {s.whatsapp && (
        <>
          {" "}
          o por{" "}
          <a href={whatsappUrl(s.whatsapp)} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
        </>
      )}
    </>
  );
  return (
    <LegalPage
      current="privacy"
      title="Política de privacidad"
      intro={
        <p>
          En {s.businessName} cuidamos tus datos según la Ley 25.326 de Protección de los Datos Personales. Acá te
          contamos qué datos juntamos, para qué y cómo podés ejercer tus derechos.
        </p>
      }
    >
      <Prose>
        <h2>Quién es responsable de tus datos</h2>
        <p>El responsable de la base de datos es el titular del comercio:</p>
        <SellerData settings={s} />

        <h2>Qué datos juntamos</h2>
        <ul>
          <li>
            Para tu pedido: nombre y apellido, teléfono y, si elegís envío a domicilio, la dirección y el barrio. Si nos
            dejás una nota, también.
          </li>
          <li>Tu correo electrónico, solo si nos lo das (por ejemplo, en el Botón de arrepentimiento). Es opcional.</li>
          <li>
            Del pedido: los productos, los importes, el estado y el número de operación que nos informa Mercado Pago. No
            recibimos ni guardamos los datos de tu tarjeta.
          </li>
          <li>
            Si usás el Botón de arrepentimiento: nombre, teléfono o correo, el número de pedido y el comentario que
            escribas.
          </li>
        </ul>

        <h2>Para qué los usamos</h2>
        <ul>
          <li>Preparar, cobrar y entregar tu pedido, y avisarte cuando esté listo.</li>
          <li>Atender consultas, reclamos y pedidos de arrepentimiento.</li>
          <li>Cumplir con nuestras obligaciones legales.</li>
        </ul>
        <p>No usamos tus datos para publicidad, no los vendemos y no se los damos a nadie para sus propios fines.</p>

        <h2>Qué datos son obligatorios</h2>
        <p>
          El nombre y el teléfono son necesarios para hacer el pedido; la dirección y el barrio, solo para el envío. Si
          no los das, no podemos tomar ni entregar el pedido. El correo y las notas son opcionales. Si un dato es
          incorrecto, puede que no podamos contactarte o entregarte el pedido.
        </p>

        <h2>Quién más trata tus datos</h2>
        <ul>
          <li>
            <strong>Mercado Pago</strong>, si pagás online: procesa el pago con su propia{" "}
            <a href={MERCADO_PAGO_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
              política de privacidad
            </a>
            .
          </li>
          <li>
            <strong>Los proveedores de alojamiento del sitio y de base de datos</strong>: guardan el sitio y los pedidos
            por cuenta nuestra, solo para prestarnos ese servicio.
          </li>
          <li>
            <strong>WhatsApp</strong>, si mandás el pedido por ahí: el mensaje viaja por ese servicio, con sus propias
            condiciones.
          </li>
          <li>
            <strong>Sanity</strong>: lo usamos solo para el contenido del catálogo (fotos y descripciones). No recibe
            tus datos.
          </li>
          <li>Una autoridad competente, si nos lo pide según la ley.</li>
        </ul>

        <h2>Datos fuera de la Argentina</h2>
        <p>
          Algunos de estos proveedores guardan la información en servidores fuera del país (por ejemplo, en Estados
          Unidos). Solo les damos lo necesario para que nos presten su servicio.
        </p>

        <h2>Cuánto tiempo los guardamos</h2>
        <p>
          Mientras los necesitemos para lo que contamos arriba y durante los plazos que exige la ley. Después los
          borramos o los dejamos anónimos.
        </p>

        <h2>Tus derechos</h2>
        <ul>
          <li>
            <strong>Acceso:</strong> podés pedirnos qué datos tuyos tenemos. Es gratis cada seis meses (o antes, si
            acreditás un interés legítimo) y te respondemos dentro de los 10 días corridos.
          </li>
          <li>
            <strong>Rectificación, actualización y supresión:</strong> podés pedirnos que corrijamos, actualicemos o
            borremos tus datos, salvo que la ley nos obligue a conservarlos. Lo hacemos dentro de los 5 días hábiles.
          </li>
        </ul>
        <p>
          Para ejercerlos, escribinos a {contact} con tu nombre y, si lo tenés, el número de pedido. Para cuidar tus
          datos, podemos pedirte que confirmes que sos vos.
        </p>
        <p className="rounded-xl border-2 border-ink bg-mustard-soft p-4">
          {AAIP_LEGEND}{" "}
          <a href={AAIP_URL} target="_blank" rel="noopener noreferrer">
            Sitio de la Agencia
          </a>
          .
        </p>

        <h2>Cookies y almacenamiento en tu navegador</h2>
        <ul>
          <li>No usamos cookies de publicidad ni de analítica, ni herramientas de seguimiento.</li>
          <li>
            El carrito se guarda en tu navegador (almacenamiento local): solo los códigos de los productos y las
            cantidades, para que no lo pierdas si cerrás la página. Se borra al vaciar el carrito o los datos del sitio.
          </li>
          <li>
            El panel de administración y el editor de contenidos, que usa solo el personal del local, guardan una sesión
            propia. A los clientes no se les asigna.
          </li>
          <li>Al pagar, Mercado Pago puede usar sus propias cookies en su sitio, según su política.</li>
        </ul>

        <h2>Cambios</h2>
        <p>
          Si cambiamos esta política, publicamos acá la versión nueva con su fecha. Ver también los{" "}
          <Link href={LEGAL_PATHS.terms}>Términos y condiciones</Link>.
        </p>
      </Prose>
    </LegalPage>
  );
}
