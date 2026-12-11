"use client";

import { useDeferredValue, useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import Otter from "@/components/brand/Otter";
import type { CatalogProduct, Category, StockSource } from "@/lib/catalog/types";
import ProductCard from "./ProductCard";

type Sort = "relevance" | "price-asc" | "price-desc" | "name";

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

interface Props {
  products: CatalogProduct[];
  categories: Category[];
  stockSource: StockSource;
}

export default function CatalogBrowser({ products, categories, stockSource }: Props) {
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("relevance");
  const deferredQuery = useDeferredValue(query);
  const searchId = useId();
  const sortId = useId();

  // Solo categorías que tienen productos.
  const usedCategories = useMemo(() => {
    const used = new Set(products.map((p) => p.category?.slug));
    return categories.filter((c) => used.has(c.slug));
  }, [products, categories]);

  const visible = useMemo(() => {
    const q = normalize(deferredQuery.trim());
    const filtered = products.filter((p) => {
      if (category && p.category?.slug !== category) return false;
      if (!q) return true;
      return normalize(`${p.name} ${p.description} ${p.category?.name ?? ""} ${p.tags.join(" ")}`).includes(q);
    });
    const byPrice = (a: CatalogProduct, b: CatalogProduct) => (a.price ?? Infinity) - (b.price ?? Infinity);
    switch (sort) {
      case "price-asc":
        return filtered.sort(byPrice);
      case "price-desc":
        return filtered.sort((a, b) => byPrice(b, a));
      case "name":
        return filtered.sort((a, b) => a.name.localeCompare(b.name, "es"));
      default:
        // Primero lo que hay en stock.
        return filtered.sort((a, b) => Number(a.stock.status === "out") - Number(b.stock.status === "out"));
    }
  }, [products, category, deferredQuery, sort]);

  return (
    <section id="productos" aria-labelledby="productos-titulo" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12">
      <h2 id="productos-titulo" className="text-5xl">
        Nuestros productos
      </h2>

      {stockSource !== "live" && products.length > 0 && (
        <p className="mt-4 rounded-xl border-2 border-ink bg-mustard-soft p-3">
          Ahora no podemos consultar el stock del local: lo que ves está <strong>a confirmar</strong>.
        </p>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={searchId} className="mb-1 block font-bold">
            Buscar
          </label>
          <div className="relative">
            <Search size={20} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Almendras, sin TACC, yerba…"
              className="field pl-10"
            />
          </div>
        </div>
        <div>
          <label htmlFor={sortId} className="mb-1 block font-bold">
            Ordenar
          </label>
          <select id={sortId} value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="field">
            <option value="relevance">Destacados</option>
            <option value="price-asc">Menor precio</option>
            <option value="price-desc">Mayor precio</option>
            <option value="name">A a Z</option>
          </select>
        </div>
      </div>

      {usedCategories.length > 0 && (
        <div role="group" aria-label="Filtrar por categoría" className="mt-4 flex flex-wrap gap-2">
          {[{ name: "Todo", slug: null as string | null }, ...usedCategories].map((c) => {
            const active = category === c.slug;
            return (
              <button
                key={c.slug ?? "todo"}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(c.slug)}
                className={`min-h-11 rounded-full border-2 border-ink px-4 font-bold ${
                  active ? "bg-ink text-kraft" : "bg-paper hover:bg-mustard-soft"
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {visible.length} {visible.length === 1 ? "producto" : "productos"}
      </p>

      {visible.length === 0 ? (
        <div className="mt-10 flex flex-col items-center gap-3 text-center">
          <Otter className="h-40 w-auto" />
          <p className="font-hand text-4xl">
            {products.length === 0 ? "Estamos acomodando las góndolas" : "No encontramos eso"}
          </p>
          <p className="text-ink-soft">
            {products.length === 0
              ? "Volvé en un rato o escribinos por WhatsApp."
              : "Probá con otra palabra o mirá todas las categorías."}
          </p>
          {products.length > 0 && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setQuery("");
                setCategory(null);
              }}
            >
              Ver todo
            </button>
          )}
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((p, i) => (
            <li key={p.sku} className="flex">
              <ProductCard product={p} priority={i < 4} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
