import "server-only";
import { serverEnv } from "@/lib/env/server";
import { FakeErp } from "./fake";
import type { ErpClient } from "./types";

export * from "./types";

let instance: ErpClient | null = null;

// Mientras ERP_API_URL esté vacío se usa el sistema simulado.
export function getErp(): ErpClient {
  if (instance) return instance;
  if (serverEnv.ERP_API_URL) {
    throw new Error("Todavía no hay conector para el sistema de gestión configurado en ERP_API_URL");
  }
  instance = new FakeErp();
  return instance;
}

/** Corta la espera para que una caída del sistema no cuelgue la página. */
export async function withTimeout<T>(promise: Promise<T>, ms = 4000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Tiempo de espera agotado (${ms} ms)`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
