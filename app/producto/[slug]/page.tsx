import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import AddToCart from "@/components/catalog/AddToCart";
import StockBadge from "@/components/catalog/StockBadge";
import { TAG_LABELS } from "@/components/catalog/tags";
import { getCatalog, getProductBySlug } from "@/lib/catalog";
import { publicEnv } from "@/lib/env/public";
import { formatPrice } from "@/lib/format";

export const revalidate = 60;

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const { products } = await getCatalog();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Producto no encontrado" };
  const description = product.description || `${product.name} en Vergel, almacén de barrio en Corrientes.`;
  return {
    title: product.name,
    description,
    alternates: { canonical: `/producto/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      images: product.image ? [{ url: product.image.url, alt: product.image.alt }] : undefined,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const images = [product.image, ...product.gallery].filter((i) => i !== null);
  const availability =
    product.stock.status === "out" ? "https://schema.org/OutOfStock" : "https://schema.org/InStock";

  // Datos estructurados para Google (precio y disponibilidad).
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description || undefined,
    image: images.map((i) => (i.url.startsWith("http") ? i.url : `${publicEnv.siteUrl}${i.url}`)),
    offers:
      product.price !== null
        ? {
            "@type": "Offer",
            priceCurrency: "ARS",
            price: product.price,
            availability,
            url: `${publicEnv.siteUrl}/producto/${product.slug}`,
          }
        : undefined,
  };

  return (
    <article className="mx-auto max-w-6xl px-4 py-8">
      <script
        type="application/ld+json"
        // JSON.stringify escapa comillas; se escapa "<" para que no cierre el <script>.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="Migas de pan" className="mb-6 text-sm">
        <ol className="flex flex-wrap gap-2">
          <li>
            <Link href="/" className="underline underline-offset-4">
              Inicio
            </Link>
            <span aria-hidden> /</span>
          </li>
          {product.category && (
            <li>
              <Link href="/#productos" className="underline underline-offset-4">
                {product.category.name}
              </Link>
              <span aria-hidden> /</span>
            </li>
          )}
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <div className="card relative aspect-[4/5] overflow-hidden">
            {images[0] && (
              <Image
                src={images[0].url}
                alt={images[0].alt}
                fill
                priority
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover"
              />
            )}
          </div>
          {images.length > 1 && (
            <ul className="grid grid-cols-4 gap-2">
              {images.slice(1).map((img) => (
                <li key={img.url} className="card relative aspect-square overflow-hidden">
                  <Image src={img.url} alt={img.alt} fill sizes="120px" className="object-cover" />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          {product.category && <p className="text-ink-soft">{product.category.name}</p>}
          <h1 className="text-5xl md:text-6xl">{product.name}</h1>
          {product.presentation && <p className="text-lg">{product.presentation}</p>}

          <div>
            {product.listPrice && (
              <p className="text-ink-soft line-through">
                <span className="sr-only">Antes </span>
                {formatPrice(product.listPrice)}
              </p>
            )}
            <p className="text-4xl font-bold tabular-nums">
              {product.price !== null ? formatPrice(product.price) : "Consultá el precio"}
            </p>
          </div>
          <StockBadge status={product.stock.status} />

          {product.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Características">
              {product.tags.map((t) => (
                <li key={t} className="rounded-full border-2 border-ink bg-olive-soft px-3 py-0.5 font-bold">
                  {TAG_LABELS[t] ?? t}
                </li>
              ))}
            </ul>
          )}

          {product.description && <p className="text-lg">{product.description}</p>}

          <AddToCart
            sku={product.sku}
            name={product.name}
            price={product.price}
            maxQuantity={product.stock.status === "out" ? 0 : Math.floor(product.stock.quantity ?? 0)}
          />
        </div>
      </div>
    </article>
  );
}
