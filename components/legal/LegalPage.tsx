import Link from "next/link";
import { LEGAL_PATHS, LEGAL_TEXTS_UPDATED } from "@/lib/legal/content";

const LINKS = [
  { key: "terms", href: LEGAL_PATHS.terms, label: "Términos y condiciones" },
  {
    key: "privacy",
    href: LEGAL_PATHS.privacy,
    label: "Política de privacidad",
  },
  {
    key: "revocation",
    href: LEGAL_PATHS.revocation,
    label: "Botón de arrepentimiento",
  },
] as const;

// Estilos de texto largo para las páginas legales (sin plugin de tipografía).
const PROSE =
  "[&_a]:font-bold [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-10 [&_h2]:text-3xl [&_h3]:mt-6 [&_h3]:text-2xl [&_p]:mt-3 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-6 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6";

export function Prose({ children }: { children: React.ReactNode }) {
  return <div className={PROSE}>{children}</div>;
}

export default function LegalPage({
  current,
  title,
  intro,
  children,
}: {
  current: (typeof LINKS)[number]["key"];
  title: string;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <nav aria-label="Legales" className="flex flex-wrap gap-2">
        {LINKS.map((l) => (
          <Link
            key={l.key}
            href={l.href}
            className="btn-secondary aria-[current=page]:bg-olive-soft"
            aria-current={l.key === current ? "page" : undefined}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <article className="card mt-6 p-6 md:p-10">
        <h1 className="text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-soft">Última actualización: {LEGAL_TEXTS_UPDATED}</p>
        <div className="mt-4 text-lg">{intro}</div>
        {children}
      </article>
    </div>
  );
}
