import type { SaleUnit } from "@/lib/erp/types";

export type StockStatus = "available" | "low" | "out" | "unconfirmed";

export interface ProductImage {
  url: string;
  alt: string;
}

export interface Category {
  name: string;
  slug: string;
  order: number;
}

/** Lo que viene de Sanity (o de la semilla en desarrollo). */
export interface ProductContent {
  sku: string;
  slug: string;
  name: string;
  description: string;
  category: Category | null;
  tags: string[];
  image: ProductImage | null;
  gallery: ProductImage[];
  presentation: string | null;
  isNew: boolean;
}

/** Contenido más precio y stock del sistema de gestión. */
export interface CatalogProduct extends ProductContent {
  price: number | null;
  listPrice: number | null;
  unit: SaleUnit;
  stock: { status: StockStatus; quantity: number | null };
}

export interface OpeningHours {
  days: string;
  hours: string;
  note: string | null;
}

export interface Banner {
  title: string;
  text: string | null;
}

export interface SiteSettings {
  businessName: string;
  address: string | null;
  addressReference: string | null;
  city: string | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  /** Datos del vendedor para los legales. null: se muestra "Dato a completar". */
  legalName: string | null;
  /** Con guiones: 30-12345678-9. */
  cuit: string | null;
  taxCondition: string | null;
  legalAddress: string | null;
  openingHours: OpeningHours[];
  /** Zona donde se hacen envíos a domicilio. Nunca vacía (si falta en Sanity, "Corrientes Capital"). */
  deliveryArea: string;
  /** Barrios con envío. Vacío: no se pide barrio. */
  deliveryNeighborhoods: string[];
  shippingCost: number | null;
  freeShippingThreshold: number | null;
  heroTitle: string;
  heroSubtitle: string | null;
  banners: Banner[];
}

/** Qué tan fresco es el stock que se muestra. */
export type StockSource = "live" | "cache" | "none";
