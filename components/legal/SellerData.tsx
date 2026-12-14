import type { SiteSettings } from "@/lib/catalog/types";
import { whatsappUrl } from "@/lib/format";
import LegalValue from "./LegalValue";

/** Identificación del vendedor (Res. SCI 270/2020). Lo que falta se marca, nunca se inventa. */
export default function SellerData({ settings }: { settings: SiteSettings }) {
  const store = settings.address
    ? [settings.address, settings.addressReference, settings.city].filter(Boolean).join(", ")
    : null;
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "Razón social", value: <LegalValue value={settings.legalName} /> },
    { label: "Nombre comercial", value: settings.businessName },
    { label: "CUIT", value: <LegalValue value={settings.cuit} /> },
    {
      label: "Condición frente al IVA",
      value: <LegalValue value={settings.taxCondition} />,
    },
    {
      label: "Domicilio legal",
      value: <LegalValue value={settings.legalAddress} />,
    },
    { label: "Local", value: <LegalValue value={store} /> },
    {
      label: "Correo de contacto",
      value: settings.email ? <a href={`mailto:${settings.email}`}>{settings.email}</a> : <LegalValue value={null} />,
    },
    {
      label: "WhatsApp",
      value: settings.whatsapp ? (
        <a href={whatsappUrl(settings.whatsapp)} target="_blank" rel="noopener noreferrer">
          +{settings.whatsapp}
        </a>
      ) : (
        <LegalValue value={null} />
      ),
    },
  ];
  return (
    <dl className="mt-4 grid gap-x-6 gap-y-2 rounded-xl border-2 border-ink bg-kraft p-4 sm:grid-cols-[auto_1fr]">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="font-bold">{row.label}</dt>
          <dd className="break-words">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
