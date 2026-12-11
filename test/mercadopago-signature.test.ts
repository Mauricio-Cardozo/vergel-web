import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

const SECRET = "secreto-de-prueba-de-mercadopago";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function load() {
  vi.stubEnv("MP_WEBHOOK_SECRET", SECRET);
  vi.resetModules();
  return import("@/lib/payments/mercadopago");
}

function signedRequest(dataId: string, requestId: string, ts: string, secret = SECRET) {
  const v1 = createHmac("sha256", secret).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest("hex");
  return new Request(`http://localhost/api/webhooks/mercadopago?data.id=${dataId}&type=payment`, {
    method: "POST",
    headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": requestId },
  });
}

describe("firma del webhook de Mercado Pago", () => {
  it("acepta una firma correcta", async () => {
    const { verifyWebhookSignature } = await load();
    expect(verifyWebhookSignature(signedRequest("123456", "req-1", "1700000000"), "123456")).toEqual({ ok: true });
  });

  it("rechaza si cambia el id del pago", async () => {
    const { verifyWebhookSignature } = await load();
    const result = verifyWebhookSignature(signedRequest("123456", "req-1", "1700000000"), "999999");
    expect(result.ok).toBe(false);
  });

  it("rechaza una firma hecha con otro secreto", async () => {
    const { verifyWebhookSignature } = await load();
    const result = verifyWebhookSignature(signedRequest("123456", "req-1", "1700000000", "otro-secreto"), "123456");
    expect(result).toEqual({ ok: false, reason: "SignatureMismatch" });
  });

  it("rechaza sin cabecera", async () => {
    const { verifyWebhookSignature } = await load();
    const result = verifyWebhookSignature(new Request("http://localhost/x", { method: "POST" }), "123456");
    expect(result).toEqual({ ok: false, reason: "MissingSignatureHeader" });
  });
});
