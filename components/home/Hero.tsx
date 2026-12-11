import Otter from "@/components/brand/Otter";
import type { SiteSettings } from "@/lib/catalog/types";

export default function Hero({ settings }: { settings: SiteSettings }) {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 md:grid-cols-[1fr_auto] md:py-16">
      <div>
        <h1 className="text-6xl md:text-7xl">{settings.heroTitle}</h1>
        {settings.heroSubtitle && <p className="mt-4 max-w-xl text-xl">{settings.heroSubtitle}</p>}
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#productos" className="btn-primary">
            Ver productos
          </a>
          <a href="#visitanos" className="btn-secondary">
            Cómo llegar
          </a>
        </div>
      </div>
      <div className="relative mx-auto">
        <div aria-hidden className="absolute inset-4 -z-10 rounded-full bg-mustard" />
        <Otter className="h-64 w-auto md:h-80" title="La nutria de Vergel tomando mate" />
      </div>
    </section>
  );
}
