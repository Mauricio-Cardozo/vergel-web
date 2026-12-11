import CatalogBrowser from "@/components/catalog/CatalogBrowser";
import Banners from "@/components/home/Banners";
import Faq from "@/components/home/Faq";
import Hero from "@/components/home/Hero";
import { getCatalog, getSiteSettings } from "@/lib/catalog";

// El contenido cambia poco (y Sanity avisa); el stock se refresca cada minuto.
export const revalidate = 60;

export default async function HomePage() {
  const [catalog, settings] = await Promise.all([getCatalog(), getSiteSettings()]);
  return (
    <>
      <Hero settings={settings} />
      <Banners banners={settings.banners} />
      <CatalogBrowser
        products={catalog.products}
        categories={catalog.categories}
        stockSource={catalog.stockSource}
      />
      <Faq settings={settings} />
    </>
  );
}
