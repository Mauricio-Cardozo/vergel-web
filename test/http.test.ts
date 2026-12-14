import { afterEach, describe, expect, it, vi } from "vitest";
import { BodyError, readJson, rejectCrossSite } from "@/lib/security/http";

const URL_API = "http://tienda.test/api/checkout";

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request(URL_API, { method: "POST", body, headers });

async function bodyError(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BodyError);
  return (error as BodyError).status;
}

describe("lectura del cuerpo JSON", () => {
  it("acepta application/json, con o sin charset", async () => {
    expect(await readJson(post('{"a":1}', { "content-type": "application/json" }))).toEqual({ a: 1 });
    expect(await readJson(post('{"a":"ñ"}', { "content-type": "Application/JSON; charset=UTF-8" }))).toEqual({ a: "ñ" });
  });

  it("rechaza con 415 lo que un formulario u otro sitio manda sin consulta previa", async () => {
    for (const type of ["text/plain", "text/plain;charset=UTF-8", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "application/jsonx"]) {
      expect(await bodyError(readJson(post('{"a":1}', { "content-type": type }))), type).toBe(415);
    }
    expect(await bodyError(readJson(post('{"a":1}')))).toBe(415);
  });

  it("corta con 413 por Content-Length o mientras lee un envío por partes", async () => {
    const json = { "content-type": "application/json" };
    expect(await bodyError(readJson(post("{}", { ...json, "content-length": "20000" })))).toBe(413);

    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        controller.enqueue(new TextEncoder().encode(`"${"x".repeat(4096)}",`));
        if (pulled > 100) controller.close();
      },
    });
    const chunked = new Request(URL_API, { method: "POST", body: stream, headers: json, duplex: "half" } as RequestInit);
    expect(await bodyError(readJson(chunked, { maxBytes: 16_384 }))).toBe(413);
    // No siguió leyendo después del tope.
    expect(pulled).toBeLessThan(10);
  });

  it("rechaza con 400 un JSON roto o vacío", async () => {
    const json = { "content-type": "application/json" };
    expect(await bodyError(readJson(post("{roto", json)))).toBe(400);
    expect(await bodyError(readJson(post("", json)))).toBe(400);
    expect(await bodyError(readJson(post(new Uint8Array([0x7b, 0xff, 0x7d]), json)))).toBe(400);
  });

  it("con anyContentType acepta avisos sin el tipo (webhooks firmados)", async () => {
    expect(await readJson(post('{"ok":true}', { "content-type": "text/plain" }), { anyContentType: true })).toEqual({ ok: true });
  });
});

describe("pedidos de otros sitios (CSRF)", () => {
  const check = (headers: Record<string, string>) =>
    rejectCrossSite(post("{}", { host: "tienda.test", ...headers }))?.status ?? null;

  it("deja pasar los de la propia tienda", () => {
    expect(check({ "sec-fetch-site": "same-origin", origin: "http://tienda.test" })).toBeNull();
    expect(check({ "sec-fetch-site": "none" })).toBeNull();
  });

  it("corta los que vienen de otro sitio o de un subdominio", () => {
    expect(check({ "sec-fetch-site": "cross-site", origin: "https://otro.test" })).toBe(403);
    expect(check({ "sec-fetch-site": "same-site", origin: "https://sub.tienda.test" })).toBe(403);
  });

  it("sin Sec-Fetch-Site compara Origin con el host", () => {
    expect(check({ origin: "http://tienda.test" })).toBeNull();
    expect(check({ origin: "http://TIENDA.test" })).toBeNull();
    expect(check({ origin: "https://otro.test" })).toBe(403);
    expect(check({ origin: "http://tienda.test:8080" })).toBe(403);
    expect(check({ origin: "null" })).toBe(403);
    expect(check({ origin: "https://otro.test", "x-forwarded-host": "tienda.test" })).toBe(403);
    expect(check({ origin: "https://tienda.test", host: "interno:3000", "x-forwarded-host": "tienda.test" })).toBeNull();
  });

  it("sin Sec-Fetch-Site ni Origin no es un navegador y sigue (lo frenan límite y validación)", () => {
    expect(check({})).toBeNull();
  });
});

describe("POST /api/checkout", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/payments/config");
    vi.doUnmock("@/lib/orders/create");
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadRoute() {
    // Sin plataforma detectada: la IP sale de x-real-ip.
    for (const name of ["VERCEL", "SITE_ID", "SITE_NAME", "TRUSTED_IP_HEADER", "DATABASE_URL"]) vi.stubEnv(name, "");
    vi.resetModules();
    const createOrder = vi.fn(async () => ({ orderId: "o1", redirectUrl: "https://mp.test/pagar" }));
    vi.doMock("@/lib/payments/config", () => ({ isOnlinePaymentEnabled: () => true }));
    vi.doMock("@/lib/orders/create", async (importOriginal) => ({
      ...(await importOriginal<typeof import("@/lib/orders/create")>()),
      createOrder,
    }));
    const route = await import("@/app/api/checkout/route");
    return { POST: route.POST, createOrder };
  }

  const body = JSON.stringify({
    lines: [{ sku: "VG-001", quantity: 1 }],
    customer: { fullName: "Ana Pérez", phone: "3794010000", deliveryMethod: "PICKUP" },
  });

  it("no crea pedidos desde otro sitio", async () => {
    const { POST, createOrder } = await loadRoute();
    const response = await POST(
      post(body, { "content-type": "application/json", "sec-fetch-site": "cross-site", "x-real-ip": "203.0.113.70" }),
    );
    expect(response.status).toBe(403);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("no acepta un cuerpo text/plain", async () => {
    const { POST, createOrder } = await loadRoute();
    const response = await POST(post(body, { "content-type": "text/plain", "x-real-ip": "203.0.113.71" }));
    expect(response.status).toBe(415);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("el pedido de la propia tienda pasa con la IP confiable", async () => {
    const { POST, createOrder } = await loadRoute();
    const response = await POST(
      post(body, { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-real-ip": "203.0.113.72" }),
    );
    expect(response.status).toBe(200);
    expect(createOrder).toHaveBeenCalledWith(expect.objectContaining({ lines: [{ sku: "VG-001", quantity: 1 }] }), {
      ip: "203.0.113.72",
    });
  });
});
