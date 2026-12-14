import "server-only";
import { requireDb } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { generateRevocationCode } from "./code";
import type { RevocationInput } from "./schema";

const MAX_ATTEMPTS = 5;

/**
 * Guarda el pedido de arrepentimiento y devuelve su código. No consulta los
 * pedidos: la respuesta es la misma exista o no el número que escribió la persona.
 */
export async function createRevocationRequest(
  input: RevocationInput,
  generateCode: () => string = generateRevocationCode,
): Promise<{ code: string }> {
  const db = requireDb();
  for (let attempt = 1; ; attempt++) {
    const code = generateCode();
    try {
      await db.revocationRequest.create({
        data: {
          code,
          orderNumber: input.orderNumber ?? null,
          name: input.name,
          contact: input.contact,
          message: input.message || null,
        },
      });
      return { code };
    } catch (error) {
      // Código repetido (muy raro): se prueba con otro.
      const repeated = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (repeated && attempt < MAX_ATTEMPTS) continue;
      throw error;
    }
  }
}
