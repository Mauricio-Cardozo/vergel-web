import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { db } from "@/lib/db";
import { csvResponse, orderExportRangeSchema, ordersCsv } from "@/lib/manual/export";

export const dynamic = "force-dynamic";

const plain = (message: string, status: number) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * Pedidos de un rango de fechas en CSV. Incluye nombre y teléfono del cliente:
 * solo para administración, nunca en caché.
 */
export async function GET(request: NextRequest) {
  await requireAdmin();
  if (!db) return plain("Falta configurar la base de datos.", 503);
  const params = request.nextUrl.searchParams;
  const range = orderExportRangeSchema().safeParse({ desde: params.get("desde"), hasta: params.get("hasta") });
  if (!range.success) return plain(range.error.issues[0]?.message ?? "Fechas inválidas.", 400);
  const { from, to, desde, hasta } = range.data;

  const orders = await db.order.findMany({
    where: { createdAt: { gte: from, lt: to } },
    orderBy: { number: "asc" },
    select: {
      number: true,
      createdAt: true,
      status: true,
      deliveryMethod: true,
      total: true,
      customerName: true,
      customerPhone: true,
      items: { select: { name: true, quantity: true }, orderBy: { name: "asc" } },
    },
  });
  const rows = orders.map((o) => ({
    ...o,
    total: o.total.toFixed(2),
    items: o.items.map((i) => ({ name: i.name, quantity: i.quantity.toFixed(3) })),
  }));
  return csvResponse(ordersCsv(rows), `vergel-pedidos-${desde}-a-${hasta}.csv`);
}
