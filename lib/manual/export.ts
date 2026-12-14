import { z } from "zod";
import { STATUS_LABEL } from "@/lib/admin/format";
import { toCsv, type Cell } from "@/lib/csv/write";
import type { DeliveryMethod, OrderStatus } from "@/lib/generated/prisma/enums";
import type { AdminProduct } from "./admin";
import { formatDecimalAr } from "./numbers";

// Exportaciones a CSV para abrir con Excel en Argentina: ";" como separador,
// coma decimal, BOM y fechas en hora de Argentina. El CSV de productos se puede
// volver a importar tal cual (la importación ignora las columnas que no usa).

const TIME_ZONE = "America/Argentina/Buenos_Aires";
/** Argentina no tiene horario de verano: siempre UTC-3. */
const AR_OFFSET = "-03:00";
export const MAX_EXPORT_DAYS = 90;
const DEFAULT_EXPORT_DAYS = 30;
const DAY_MS = 86_400_000;

const dateTime = new Intl.DateTimeFormat("es-AR", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** "14/12/2026 09:05" en hora de Argentina. */
export const formatDateTimeAr = (d: Date) => dateTime.format(d).replace(",", "");
/** "2026-12-14": el día en Argentina. */
export const dayInAr = (d: Date) => isoDay.format(d);

const money = (value: string | number) => formatDecimalAr(value, 2, 2);
const quantity = (value: string | number) => formatDecimalAr(value, 0, 3);

export const PRODUCT_COLUMNS = [
  "sku",
  "nombre",
  "precio",
  "precio_lista",
  "stock",
  "reservado",
  "disponible",
  "unidad",
  "activo",
  "en_sanity",
  "actualizado",
  "actualizado_por",
] as const;

/**
 * CSV de productos. El nombre es el cargado a mano (el de la lista de precios)
 * y, si no hay carga, el de la ficha. Los productos sin carga salen sin precio
 * ni stock: al reimportar el archivo se ignoran.
 */
export function productsCsv(products: AdminProduct[], sanityOk: boolean): string {
  const rows: Cell[][] = [[...PRODUCT_COLUMNS]];
  for (const p of products) {
    const m = p.manual;
    const inSanity = !sanityOk ? "" : p.flags.includes("sin-ficha") ? "no" : "sí";
    rows.push([
      p.sku,
      m?.name ?? p.name,
      m ? money(m.price) : "",
      m?.listPrice ? money(m.listPrice) : "",
      m ? quantity(m.stock) : "",
      quantity(p.reserved),
      p.available === null ? "" : quantity(p.available),
      m?.unit ?? "",
      m ? (m.active ? "sí" : "no") : "",
      inSanity,
      m ? formatDateTimeAr(m.updatedAt) : "",
      m?.updatedBy ?? "",
    ]);
  }
  return toCsv(rows);
}

export interface ExportOrder {
  number: number;
  createdAt: Date;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  total: string | number;
  customerName: string;
  customerPhone: string;
  items: { name: string; quantity: string | number }[];
}

const DELIVERY_LABEL: Record<DeliveryMethod, string> = { PICKUP: "Retiro en el local", DELIVERY: "Envío" };

/** CSV de pedidos. Lleva nombre y teléfono: es para uso interno del local. */
export function ordersCsv(orders: ExportOrder[]): string {
  const rows: Cell[][] = [["numero", "fecha", "estado", "entrega", "total", "productos", "nombre", "telefono"]];
  for (const o of orders) {
    rows.push([
      o.number,
      formatDateTimeAr(o.createdAt),
      STATUS_LABEL[o.status],
      DELIVERY_LABEL[o.deliveryMethod],
      money(o.total),
      o.items.map((i) => `${quantity(i.quantity)} × ${i.name}`).join(" | "),
      o.customerName,
      o.customerPhone,
    ]);
  }
  return toCsv(rows);
}

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00${AR_OFFSET}`)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s), {
    message: "Fecha inválida.",
  });

const optionalDay = z.preprocess((v) => (v === "" || v === null ? undefined : v), day.optional());

/**
 * desde/hasta (AAAA-MM-DD, días en Argentina, los dos incluidos) → rango
 * [from, to) en UTC. Sin fechas: los últimos 30 días. Como máximo 90 días.
 */
export function orderExportRangeSchema(now = new Date()) {
  return z
    .object({ desde: optionalDay, hasta: optionalDay })
    .transform(({ desde, hasta }, ctx) => {
      const lastDay = hasta ?? dayInAr(now);
      const to = new Date(Date.parse(`${lastDay}T00:00:00${AR_OFFSET}`) + DAY_MS);
      const from = desde
        ? new Date(`${desde}T00:00:00${AR_OFFSET}`)
        : new Date(to.getTime() - DEFAULT_EXPORT_DAYS * DAY_MS);
      const days = Math.round((to.getTime() - from.getTime()) / DAY_MS);
      if (days < 1) {
        ctx.addIssue({ code: "custom", message: "La fecha «desde» tiene que ser anterior o igual a «hasta»." });
        return z.NEVER;
      }
      if (days > MAX_EXPORT_DAYS) {
        ctx.addIssue({ code: "custom", message: `El rango puede ser de hasta ${MAX_EXPORT_DAYS} días.` });
        return z.NEVER;
      }
      return { from, to, desde: dayInAr(from), hasta: lastDay };
    });
}

/** Encabezados comunes de las descargas: CSV con BOM, nunca en caché. */
export function csvResponse(body: string, fileName: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
