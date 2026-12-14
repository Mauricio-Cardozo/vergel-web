import { db } from "@/lib/db";
import { createRevocationRequest } from "@/lib/revocation/create";
import { revocationRequestSchema } from "@/lib/revocation/schema";
import { errorResponse, limitByIp, readJson } from "@/lib/security/http";

// Botón de arrepentimiento: guarda el pedido y devuelve el código al instante
// (Disposición SSDCyLC 954/2025, art. 5°). La respuesta es la misma exista o no
// el número de pedido, para que no sirva para averiguar pedidos ajenos.
export async function POST(request: Request) {
  const limited = await limitByIp(request, "arrepentimiento", 5, 10 * 60_000);
  if (limited) return limited;
  if (!db) {
    return errorResponse(503, "Ahora no podemos registrar el pedido desde la web. Escribinos por WhatsApp o por correo.");
  }

  let body: unknown;
  try {
    body = await readJson(request, 4096);
  } catch {
    return errorResponse(400, "Pedido inválido");
  }
  const parsed = revocationRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, "Revisá los datos del formulario.");

  try {
    const { code } = await createRevocationRequest(parsed.data);
    return Response.json({ code }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Sin datos personales en el log: solo el tipo de error.
    console.error("[arrepentimiento] no se pudo guardar:", error instanceof Error ? error.name : "error");
    return errorResponse(500, "No pudimos registrar el pedido. Probá de nuevo en unos minutos o escribinos por WhatsApp.");
  }
}
