import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { serverEnv } from "@/lib/env/server";

// Una sola instancia por proceso (en desarrollo, Next recarga módulos).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient(): PrismaClient | null {
  if (!serverEnv.DATABASE_URL) return null;
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: serverEnv.DATABASE_URL, max: 5 }),
  });
}

/** null si DATABASE_URL no está configurada (build, CI sin base). */
export const db: PrismaClient | null = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production" && db) globalForPrisma.prisma = db;

export function requireDb(): PrismaClient {
  if (!db) throw new Error("Falta configurar DATABASE_URL");
  return db;
}
