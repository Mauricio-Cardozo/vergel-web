import { Clock, Instagram, MapPin, MessageCircle } from "lucide-react";
import Otter from "@/components/brand/Otter";
import type { SiteSettings } from "@/lib/catalog/types";
import { whatsappUrl } from "@/lib/format";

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
            <li>
              <a
                href="https://www.argentina.gob.ar/produccion/defensadelconsumidor"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center underline underline-offset-4"
              >
                Defensa de las y los consumidores
              </a>
            </li>
          </ul>
        </div>
      </div>
      <p className="border-t border-kraft/30 px-4 py-4 text-center text-sm">
        © {year} {settings.businessName}. Corrientes, Argentina.
      </p>
    </footer>
  );
}
