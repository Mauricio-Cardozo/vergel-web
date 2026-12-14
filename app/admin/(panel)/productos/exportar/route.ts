import { requireAdmin } from "@/lib/admin/auth";
import { db } from "@/lib/db";
import { listAdminProducts } from "@/lib/manual/admin";
import { csvResponse, dayInAr, productsCsv } from "@/lib/manual/export";

export const dynamic = "force-dynamic";

/** Descarga de precios y stock en CSV (se puede editar en Excel y volver a importar). */
export async function GET() {
  await requireAdmin();
  if (!db) return new Response("Falta configurar la base de datos.", { status: 503, headers: { "Cache-Control": "no-store" } });
  const { products, sanityOk } = await listAdminProducts();
  return csvResponse(productsCsv(products, sanityOk), `vergel-productos-${dayInAr(new Date())}.csv`);
}
