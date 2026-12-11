"use client";

import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import type { CatalogProduct } from "@/lib/catalog/types";
import { formatPrice } from "@/lib/format";
import StockBadge from "./StockBadge";

export default function ProductCard({ product, priority }: { product: CatalogProduct; priority?: boolean }) {
  const { add, open } = useCart();
  const canBuy = product.price !== null && product.stock.status !== "out";

  return (
    <article className="card group relative flex w-full flex-col overflow-hidden transition-shadow hover:shadow-[var(--shadow-sticker)]">
      {/* Proporción 4:5 como las fotos del mural; el punto de interés lo marca Sanity. */}
      <div className="relative aspect-[4/5] overflow-hidden border-b-2 border-ink bg-kraft-dark">
        {product.image && (
          <Image
            src={product.image.url}
            alt={product.image.alt}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 280px, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        )}
        {product.isNew && (
          <span className="absolute top-2 left-2 rounded-full border-2 border-ink bg-mustard px-2 py-0.5 text-sm font-bold">
            Nuevo
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        {product.category && <p className="text-sm text-ink-soft">{product.category.name}</p>}
        <h3 className="font-sans text-base leading-snug font-bold">
          {/* El enlace cubre toda la tarjeta; el botón de agregar queda por encima. */}
          <Link href={`/producto/${product.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {product.name}
          </Link>
        </h3>
        {product.presentation && <p className="text-sm text-ink-soft">{product.presentation}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div>
            {product.listPrice && (
              <p className="text-sm text-ink-soft line-through">
                <span className="sr-only">Antes </span>
                {formatPrice(product.listPrice)}
              </p>
            )}
            <p className="text-lg font-bold tabular-nums">
              {product.price !== null ? formatPrice(product.price) : "Consultá el precio"}
            </p>
            <StockBadge status={product.stock.status} />
          </div>
          <button
            type="button"
            className="btn-icon relative z-10 bg-olive text-paper hover:bg-olive-dark"
            disabled={!canBuy}
            onClick={() => {
              add(product.sku, 1);
              open();
            }}
            aria-label={`Agregar ${product.name} al carrito`}
          >
            <Plus size={20} aria-hidden />
          </button>
        </div>
      </div>
    </article>
  );
}
