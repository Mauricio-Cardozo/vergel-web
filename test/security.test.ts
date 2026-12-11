import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadAuth(token?: string) {
  vi.stubEnv("INTERNAL_API_TOKEN", token ?? "");
  vi.resetModules();
  return import("@/lib/security/internal-auth");
}

const req = (authorization?: string) =>
  new Request("http://localhost/api/internal/sync-stock", {
    headers: authorization ? { authorization } : {},
  });

describe("autenticación de endpoints internos", () => {
  const token = "un-token-largo-de-prueba-1234567890";

  it("acepta el token correcto", async () => {
    const { isInternalRequest } = await loadAuth(token);
    expect(isInternalRequest(req(`Bearer ${token}`))).toBe(true);
  });

  it("rechaza sin cabecera, con otro token o con otro esquema", async () => {
    const { isInternalRequest } = await loadAuth(token);
    expect(isInternalRequest(req())).toBe(false);
    expect(isInternalRequest(req("Bearer otro-token-cualquiera-123456"))).toBe(false);
    expect(isInternalRequest(req(`Basic ${token}`))).toBe(false);
  });

  it("rechaza todo si no hay token configurado", async () => {
    const { isInternalRequest } = await loadAuth();
    expect(isInternalRequest(req("Bearer "))).toBe(false);
  });
});

describe("límite de pedidos", () => {
  it("corta al pasar el límite", async () => {
    const { rateLimit } = await import("@/lib/security/rate-limit");
    const key = `prueba-${Math.random()}`;
    expect(rateLimit(key, 2, 60_000).ok).toBe(true);
    expect(rateLimit(key, 2, 60_000).ok).toBe(true);
    const third = rateLimit(key, 2, 60_000);
    expect(third.ok).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
  });
});
