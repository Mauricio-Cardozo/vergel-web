import "server-only";
import {
  InvalidWebhookSignatureError,
  MercadoPagoConfig,
  Payment,
  Preference,
  WebhookSignatureValidator,
} from "mercadopago";
import { publicEnv } from "@/lib/env/public";
import { requireEnv } from "@/lib/env/server";

let config: MercadoPagoConfig | null = null;

function getConfig(): MercadoPagoConfig {
  config ??= new MercadoPagoConfig({
    accessToken: requireEnv("MP_ACCESS_TOKEN"),
    options: { timeout: 8000 },
  });
  return config;
}

export interface PreferenceOrder {
  id: string;
  number: number;
  shippingCost: number;
  reservationExpiresAt: Date;
  items: { sku: string; name: string; unitPrice: number; quantity: number }[];
}

/** Crea la preferencia de Checkout Pro con los precios que guardó el servidor. */
export async function createPreference(order: PreferenceOrder): Promise<{ id: string; initPoint: string }> {
  const site = publicEnv.siteUrl;
  const https = site.startsWith("https://");
  const orderUrl = `${site}/pedido/${order.id}`;

  const items = order.items.map((item) => ({
    id: item.sku,
    title: item.name.slice(0, 250),
    quantity: item.quantity,
    unit_price: item.unitPrice,
    currency_id: "ARS",
  }));
  if (order.shippingCost > 0) {
    items.push({ id: "ENVIO", title: "Envío a domicilio", quantity: 1, unit_price: order.shippingCost, currency_id: "ARS" });
  }

  const preference = await new Preference(getConfig()).create({
    body: {
      items,
      external_reference: order.id,
      statement_descriptor: "VERGEL",
      // Solo aprobado o rechazado: sin pagos "pendientes" en efectivo que lleguen días después.
      binary_mode: true,
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      expires: true,
      expiration_date_from: new Date().toISOString(),
      expiration_date_to: order.reservationExpiresAt.toISOString(),
      back_urls: { success: orderUrl, failure: orderUrl, pending: orderUrl },
      // Mercado Pago solo acepta estas opciones con URLs públicas https.
      ...(https
        ? { auto_return: "approved", notification_url: `${site}/api/webhooks/mercadopago` }
        : {}),
      metadata: { order_number: order.number },
    },
    requestOptions: { idempotencyKey: `pref-${order.id}` },
  });

  if (!preference.id || !preference.init_point) throw new Error("Mercado Pago no devolvió la preferencia");
  return { id: preference.id, initPoint: preference.init_point };
}

export interface PaymentInfo {
  id: string;
  status: string;
  externalReference: string | null;
  amount: number | null;
  currency: string | null;
}

/** Consulta el pago a la API: el webhook solo dice "algo cambió", nunca se le cree el contenido. */
export async function getPayment(id: string): Promise<PaymentInfo> {
  const payment = await new Payment(getConfig()).get({ id });
  return {
    id: String(payment.id ?? id),
    status: payment.status ?? "unknown",
    externalReference: payment.external_reference ?? null,
    amount: payment.transaction_amount ?? null,
    currency: payment.currency_id ?? null,
  };
}

/** Valida la cabecera x-signature. Devuelve el motivo si es inválida. */
export function verifyWebhookSignature(request: Request, dataId: string | null): { ok: true } | { ok: false; reason: string } {
  try {
    WebhookSignatureValidator.validate({
      xSignature: request.headers.get("x-signature"),
      xRequestId: request.headers.get("x-request-id"),
      // La documentación pide el id en minúsculas si es alfanumérico.
      dataId: dataId?.toLowerCase() ?? null,
      secret: requireEnv("MP_WEBHOOK_SECRET"),
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof InvalidWebhookSignatureError) return { ok: false, reason: error.reason };
    throw error;
  }
}
