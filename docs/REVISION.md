# Revisión del sitio heredado (Paso 1)

Fecha: 10/12/2026. Base revisada: `master` del repo de Gusty (commit `89a91b5`).
Estado de partida: **lint con 10 errores y 5 avisos**, typecheck sin errores y **build roto** si no está `NEXT_PUBLIC_SANITY_PROJECT_ID` (el cliente de Sanity se crea al importar el módulo y tira `Configuration must contain projectId`).

## Estructura

- Una sola página (`app/page.tsx`) marcada `"use client"`: todo el sitio se renderiza en el navegador y Google ve una página casi vacía.
- Los productos se piden a Sanity **desde el navegador** y, mientras tanto, se muestra `data/products.json` (24 productos de ejemplo), que también se publicaría en producción.
- `lib/site-config.ts` es una copia exacta de `lib/sanity/client.ts`.
- `/studio` incrusta Sanity Studio (bien), pero sin `noindex`.
- No existen: página de producto, `sitemap`, `robots`, 404 propia ni metadata por producto.

## Errores concretos

| # | Dónde | Problema | Gravedad |
|---|---|---|---|
| 1 | `lib/sanity/client.ts` | Sin `projectId` el build falla: no hay CI ni previews posibles | Alta |
| 2 | `tailwind.config.ts` | Con Tailwind 4 ese archivo **no se carga** (no hay `@config`): todas las clases `vergel-*` (`bg-vergel-olive`, `text-vergel-gray`, `rounded-vergel`…) no generan CSS, y `btn-primary`/`card-product` usan variables que no existen | Alta |
| 3 | `next.config.ts` | `remotePatterns` con `hostname: "**"`: el optimizador de imágenes acepta cualquier dominio (abuso del proxy y costo) | Alta |
| 4 | Carrito | Guarda el producto entero (con precio) en `localStorage` y calcula el total con ese precio: se puede adulterar | Alta (para el pago online) |
| 5 | `components/Header.tsx` | `aria-label` con `\${cartCount}` escapado: el lector de pantalla lee literalmente "${cartCount} productos" | Media |
| 6 | `ProductDetailModal.tsx` | Banner fijo "15% OFF comprando 4 o más" en todos los productos, sin que se aplique en el total: promesa falsa al cliente | Media |
| 7 | Datos del negocio | Horarios del footer (8–13 / 17–21) y turnos de retiro (9–12 / 15–19) no coinciden con los reales (9:30–14 / 17:30–20:30); WhatsApp, umbral de envío y correo escritos en el código; Facebook y enlaces legales apuntan a `#` | Media |
| 8 | Legales | El "Botón de arrepentimiento" es obligatorio en ventas online (Res. SCI 424/2020) y hoy no lleva a ningún lado; "Ley 2247" es de otra jurisdicción, hay que confirmar cuál aplica en Corrientes | Media |
| 9 | Metadata | Dice "Envíos a todo el país" mientras el sitio dice "solo Corrientes"; `openGraph.url` apunta a `vergel.com.ar`, dominio no confirmado | Baja |
| 10 | Etiquetas | `TAG_LABELS` del modal no coincide con la lista del esquema (`popular`, `oferta` no se muestran; `sin-azucar`, `superalimento`, `gourmet` no se pueden cargar) | Baja |

## Contenido y esquema de Sanity

- `product` no tiene `sku`: no hay forma de vincularlo con el sistema de gestión.
- Precio, precio anterior y stock (booleano) se cargan en Sanity: tienen que venir del sistema de gestión.
- La categoría es un texto con una lista fija que incluye "Todos" y "OFERTAS" (no son categorías).
- Las validaciones usan `Rule: any` (5 de los 10 errores de lint).
- No hay `siteSettings` ni `category` ni banners editables.

## Maquetación y accesibilidad

- La tarjeta de producto es un `<article onClick>`: no se puede abrir con teclado.
- Modal y carrito sin `role="dialog"`, sin cerrar con Esc y sin devolver el foco.
- Botones de 28 px (`w-7 h-7`) y textos de 10–11 px (`text-[10px]`, `text-[11px]`).
- Etiquetas de formulario sin `htmlFor`: no están asociadas a su campo.
- Carrusel con avance automático sin pausa.
- Footer con gris sobre casi negro (`text-gray-500` sobre `#1E221E`): contraste insuficiente.
- La paleta real es verde esmeralda de Tailwind (`emerald-700`), no la de Vergel.
- Logo en JPG de 150×150: no alcanza para el hero.

## Dependencias

- `babel-plugin-react-compiler` instalado pero el compilador no está activado en `next.config.ts`.
- `sanity` (Studio) va en `dependencies`: correcto porque se sirve en `/studio`, pero pesa; queda aislado en esa ruta.
- Avisos de lint por `setState` dentro de `useEffect` (carrito, modal) y por `<img>` en vez de `next/image`.

## Plan por etapas

1. **Base que compila** (VER-9, VER-13): cliente de Sanity tolerante, variables validadas con zod, lint en cero.
2. **Identidad visual** (VER-14 a VER-16): tokens en `@theme`, tipografías, la nutria vectorizada, estados vacíos y 404.
3. **Sanity** (VER-17 a VER-20): `sku`, `category`, `siteSettings`, revalidación por webhook.
4. **Catálogo en el servidor** (VER-9 a VER-12): página de servidor, `/producto/[slug]`, sitemap, robots, carrito solo con SKU.
5. **Prisma y capa del sistema de gestión** (VER-22 a VER-26).
6. **Mercado Pago** (VER-27 a VER-30).
7. **/admin** (VER-31 a VER-33).

Al cerrar cada etapa: lint, typecheck y build en verde, y actualización del backlog.
