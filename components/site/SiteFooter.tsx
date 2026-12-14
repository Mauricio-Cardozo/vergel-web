import { Clock, Instagram, MapPin, MessageCircle } from "lucide-react";
import Otter from "@/components/brand/Otter";
import type { SiteSettings } from "@/lib/catalog/types";
import Link from "next/link";
import LegalValue from "@/components/legal/LegalValue";
import { whatsappUrl } from "@/lib/format";
import { CONSUMER_COMPLAINTS_URL, LEGAL_PATHS } from "@/lib/legal/content";

export default function SiteFooter({ settings }: { settings: SiteSettings }) {
  const year = new Date().getFullYear();
  return (
    <footer id="visitanos" className="mt-16 border-t-2 border-ink bg-ink text-kraft">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-3">
        <div className="flex items-start gap-4">
          <Otter className="h-24 w-auto shrink-0 text-kraft" />
          <div>
            <p className="font-hand text-4xl">{settings.businessName}</p>
            <p className="mt-1">Almacén de barrio. Fresco, natural y local.</p>
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-3xl">Visitanos</h2>
          <ul className="space-y-3">
            {settings.address && (
              <li className="flex gap-2">
                <MapPin size={20} className="mt-0.5 shrink-0" aria-hidden />
                <span>
                  {settings.address}
                  {settings.addressReference && `, ${settings.addressReference}`}
                  {settings.city && (
                    <>
                      <br />
                      {settings.city}
                    </>
                  )}
                </span>
              </li>
            )}
            {settings.openingHours.length > 0 && (
              <li className="flex gap-2">
                <Clock size={20} className="mt-0.5 shrink-0" aria-hidden />
                <dl>
                  {settings.openingHours.map((h) => (
                    <div key={h.days}>
                      <dt className="inline font-bold">{h.days}: </dt>
                      <dd className="inline">{h.hours}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            )}
          </ul>
        </div>

        <div>
          <h2 className="mb-3 text-3xl">Hablemos</h2>
          <ul className="space-y-2">
            {settings.whatsapp && (
              <li>
                <a
                  href={whatsappUrl(settings.whatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"
                >
                  <MessageCircle size={20} aria-hidden /> WhatsApp
                </a>
              </li>
            )}
            {settings.instagram && (
              <li>
                <a
                  href={`https://instagram.com/${settings.instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"
                >
                  <Instagram size={20} aria-hidden /> @{settings.instagram}
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-kraft/30">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 md:flex-row md:items-center md:justify-between">
          <nav aria-label="Legales">
            <ul className="flex flex-wrap items-center gap-x-4">
              <li>
                <Link
                  href={LEGAL_PATHS.terms}
                  className="inline-flex min-h-11 items-center underline underline-offset-4"
                >
                  Términos y condiciones
                </Link>
              </li>
              <li>
                <Link
                  href={LEGAL_PATHS.privacy}
                  className="inline-flex min-h-11 items-center underline underline-offset-4"
                >
                  Política de privacidad
                </Link>
              </li>
              <li>
                <a
                  href={CONSUMER_COMPLAINTS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center underline underline-offset-4"
                >
                  Defensa del Consumidor
                </a>
              </li>
            </ul>
          </nav>
          <Link
            href={LEGAL_PATHS.revocation}
            className="inline-flex min-h-11 items-center justify-center rounded-full border-2 border-kraft bg-mustard px-5 font-bold text-ink"
          >
            Botón de arrepentimiento
          </Link>
        </div>
        {/* Identificación del vendedor (Res. SCI 270/2020): lo que falta se marca, nunca se inventa. */}
        <p className="mx-auto max-w-6xl px-4 pb-6 text-sm">
          © {year} {settings.businessName}. Razón social: <LegalValue value={settings.legalName} /> · CUIT:{" "}
          <LegalValue value={settings.cuit} /> · {settings.taxCondition ?? <LegalValue value={null} />} · Domicilio
          legal: <LegalValue value={settings.legalAddress} /> · Corrientes, Argentina.
        </p>
      </div>
    </footer>
  );
}
