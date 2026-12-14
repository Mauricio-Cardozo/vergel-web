import { db } from "@/lib/db";
import { expireStaleOrders } from "@/lib/orders/expire";
import { retryPendingSales } from "@/lib/orders/sale";
import { isInternalRequest } from "@/lib/security/internal-auth";
import { errorResponse, limitByIp } from "@/lib/security/http";
import { purgeExpiredRateLimits } from "@/lib/security/rate-limit";
import { syncStockFromErp } from "@/lib/stock/sync";

// Endpoint interno: sin cabeceras CORS, así ningún navegador de otro sitio puede llamarlo.
export const dynamic = "force-dynamic";

async function handle(request: Request): Promise<Response> {
  const limited = limitByIp(request, "sync-stock", 10);
  if (limited) return limited;
  if (!isInternalRequest(request)) return errorResponse(401, "No autorizado");

  // Primero se ordenan las reservas: vencer pedidos impagos y reintentar ventas pendientes.
  let expired = 0;
  let salesRetried = 0;
  let rateLimitsPurged = 0;
  if (db) {
    try {
      expired = await expireStaleOrders();
      salesRetried = await retryPendingSales();
    } catch (error) {
      console.error("[sync] error al ordenar reservas:", error instanceof Error ? error.message : "error");
    }
    // Limpieza barata: un DELETE por índice de los cupos de límite vencidos.
    try {
      rateLimitsPurged = await purgeExpiredRateLimits();
    } catch (error) {
      console.error("[sync] no se pudieron borrar los límites vencidos:", error instanceof Error ? error.message : "error");
    }
  }

  const result = await syncStockFromErp();
  return Response.json(
    { ...result, expired, salesRetried, rateLimitsPurged },
    { status: result.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } },
  );
}

// GET para programadores (Vercel, GitHub Actions); POST para llamadas manuales.
export const GET = handle;
export const POST = handle;
