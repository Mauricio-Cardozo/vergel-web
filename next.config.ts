import type { NextConfig } from "next";

// ── Cabeceras de seguridad ────────────────────────────────────────────────
// La CSP va sin nonces: con nonce cada página se arma en cada visita y el
// catálogo dejaría de ser estático. Por eso scripts y estilos en línea quedan
// permitidos ('unsafe-inline': Next los necesita); lo que sí se corta es cargar
// scripts de otros dominios, objetos, <base>, formularios hacia afuera y que
// otro sitio embeba la tienda. Ver docs/OPERACION.md antes de sumar un servicio.

const isDev = process.env.NODE_ENV === "development";
// HSTS y upgrade-insecure-requests van solo en el build de producción de un sitio
// https (NEXT_PUBLIC_SITE_URL, la misma con la que vuelve Mercado Pago). En un
// `next start` local por http, el navegador pediría los archivos por https y la
// página no cargaría.
const isHttpsProduction =
  process.env.NODE_ENV === "production" && /^https:\/\//i.test(process.env.NEXT_PUBLIC_SITE_URL ?? "");

type Directives = Record<string, string[]>;

function csp(directives: Directives): string {
  return Object.entries(directives)
    .map(([name, values]) => [name, ...values].join(" "))
    .join("; ");
}

// Tienda: el navegador solo habla con la propia web (/api/cart/quote, /api/checkout).
// Las fotos de Sanity pasan por el optimizador de imágenes (mismo origen); igual
// se permite cdn.sanity.io. Las fuentes están en el repo. Mercado Pago y WhatsApp
// son navegaciones (redirección o pestaña nueva), no las limita la CSP.
const site: Directives = {
  "default-src": ["'self'"],
  "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:", "https://cdn.sanity.io"],
  "font-src": ["'self'"],
  "connect-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'self'"],
  ...(isHttpsProduction ? { "upgrade-insecure-requests": [] } : {}),
};

// Panel: igual que la tienda, pero nadie lo puede embeber.
const admin: Directives = { ...site, "frame-ancestors": ["'none'"] };

// Sanity Studio (/studio): habla con la API de Sanity (https y wss), carga sus
// fuentes, el script "bridge" de core.sanity-cdn.com y los avatares de quien
// inicia sesión (Google, GitHub). Dominios según los requisitos de red de Sanity.
const studio: Directives = {
  ...site,
  "script-src": [...site["script-src"], "https://core.sanity-cdn.com"],
  "img-src": ["'self'", "data:", "blob:", "https:"],
  "font-src": ["'self'", "data:", "https://studio-static.sanity.io"],
  "connect-src": ["'self'", "https://*.sanity.io", "wss://*.sanity.io", "https://sanity-cdn.com", "https://*.sanity-cdn.com"],
  "media-src": ["'self'", "blob:", "https://cdn.sanity.io", "https://m.sanity-cdn.com"],
  "frame-src": ["'self'", "https://*.sanity.io"],
  "worker-src": ["'self'", "blob:"],
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    // Solo el CDN de Sanity: un comodín convertiría el optimizador en un proxy abierto.
    remotePatterns: [{ protocol: "https", hostname: "cdn.sanity.io", pathname: "/images/**" }],
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      // Sin preload: el dominio definitivo todavía no está decidido.
      ...(isHttpsProduction ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
    ];
    return [
      { source: "/:path*", headers: base },
      // Cada ruta recibe una sola CSP: la general no toca /studio ni /admin, así no
      // depende de qué regla gana cuando dos ponen la misma cabecera.
      {
        source: "/((?!studio(?:/|$)|admin(?:/|$)).*)",
        headers: [
          { key: "Content-Security-Policy", value: csp(site) },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        source: "/studio/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp(studio) },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      // El panel no se guarda en caché, no se indexa y no se puede embeber.
      {
        source: "/admin/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp(admin) },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
