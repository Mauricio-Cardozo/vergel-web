import "server-only";
import { serverEnv } from "@/lib/env/server";

/** El pago online necesita base de datos y credenciales de Mercado Pago. */
export function isOnlinePaymentEnabled(): boolean {
  return Boolean(serverEnv.DATABASE_URL && serverEnv.MP_ACCESS_TOKEN && serverEnv.MP_WEBHOOK_SECRET);
}
