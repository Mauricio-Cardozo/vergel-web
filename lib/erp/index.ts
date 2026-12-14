import "server-only";
import { serverEnv } from "@/lib/env/server";
import { FakeErp } from "./fake";
import { ManualErp } from "./manual";
import type { ErpClient } from "./types";

export * from "./types";

let instance: ErpClient | null = null;

/** true si precio y stock salen de lo que carga el local en el panel (ERP_MODE=manual). */
export function isManualErp(): boolean {
  return serverEnv.ERP_MODE === "manual";
}

// ERP_MODE=manual: lo que carga el local en /admin/productos (mientras el
// sistema de gestión no tenga API). Si no, el sistema simulado, salvo que
// ERP_API_URL pida un conector real que todavía no existe.
export function getErp(): ErpClient {
  if (instance) return instance;
  if (isManualErp()) {
    instance = new ManualErp();
    return instance;
  }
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
