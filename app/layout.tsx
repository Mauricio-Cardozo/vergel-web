import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import CartDrawer from "@/components/cart/CartDrawer";
import { CartProvider } from "@/components/cart/CartProvider";
import SiteFooter from "@/components/site/SiteFooter";
import SiteHeader from "@/components/site/SiteHeader";
import { getSiteSettings } from "@/lib/catalog";
import { isOnlinePaymentEnabled } from "@/lib/payments/config";
import { publicEnv } from "@/lib/env/public";
import "./globals.css";

// Cuerpo: Lexend, sans pensada para leer fácil (y con ceros sin tachar para los precios).
// Títulos: letra hecha a mano. Las fuentes están en el repo (licencia OFL) para que
// el build no dependa de bajarlas de Google en cada compilación.
const body = localFont({
  src: "./fonts/lexend-latin-variable.woff2",
  weight: "100 900",
  variable: "--font-body",
  display: "swap",
});

const hand = localFont({
  src: "./fonts/patrick-hand-latin.woff2",
  weight: "400",
  variable: "--font-hand-family",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: {
    default: "Vergel · Almacén de barrio en Corrientes",
    template: "%s · Vergel",
  },
  description:
    "Almacén de barrio en Corrientes Capital: productos naturales, sin TACC, frutos secos, infusiones y más. Fresco, natural y local.",
  openGraph: {
    siteName: "Vergel",
    locale: "es_AR",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#f1e6d3",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSiteSettings();
  return (
    <html lang="es-AR" className={`${body.variable} ${hand.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <CartProvider>
          <SiteHeader />
          <main id="contenido" className="flex-1">
            {children}
          </main>
          <SiteFooter settings={settings} />
          <CartDrawer settings={settings} onlinePayment={isOnlinePaymentEnabled()} />
        </CartProvider>
      </body>
    </html>
  );
}
