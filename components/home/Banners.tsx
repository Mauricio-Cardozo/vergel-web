import type { Banner } from "@/lib/catalog/types";

export default function Banners({ banners }: { banners: Banner[] }) {
  if (banners.length === 0) return null;
  return (
    <section aria-label="Novedades" className="mx-auto max-w-6xl px-4">
      <ul className="grid gap-3 md:grid-cols-3">
        {banners.map((b, i) => (
          <li
            key={`${b.title}-${i}`}
            className={`card p-4 ${i % 2 === 0 ? "bg-olive-soft" : "bg-mustard-soft"}`}
          >
            <p className="font-hand text-3xl">{b.title}</p>
            {b.text && <p className="mt-1">{b.text}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
