import { afterEach, describe, expect, it, vi } from "vitest";

// Límite compartido sin base real: lo que pasa cuando falta configuración o la base falla.

async function load({ secret = "", db }: { secret?: string; db?: unknown } = {}) {
  vi.stubEnv("RATE_LIMIT_SECRET", secret);
  vi.stubEnv("DATABASE_URL", "");
  vi.resetModules();
  if (db !== undefined) vi.doMock("@/lib/db", () => ({ db }));
  return import("@/lib/security/rate-limit");
}

afterEach(() => {
  vi.doUnmock("@/lib/db");
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

const rule = { limit: 2, windowMs: 60_000 };

describe("límite compartido (checkRateLimit)", () => {
  it("sin base ni secreto usa el límite en memoria", async () => {
    const { checkRateLimit } = await load();
    const scope = `prueba-${Date.now()}`;
    expect((await checkRateLimit({ ...rule, scope, ip: "203.0.113.1" })).ok).toBe(true);
    expect((await checkRateLimit({ ...rule, scope, ip: "203.0.113.1" })).ok).toBe(true);
    const third = await checkRateLimit({ ...rule, scope, ip: "203.0.113.1" });
    expect(third.ok).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
    // Otra IP tiene su propio cupo.
    expect((await checkRateLimit({ ...rule, scope, ip: "203.0.113.2" })).ok).toBe(true);
  });

  it("con secreto pero sin base también usa la memoria", async () => {
    const { checkRateLimit } = await load({ secret: "s".repeat(32), db: null });
    expect((await checkRateLimit({ ...rule, scope: "sin-base", ip: "203.0.113.3" })).ok).toBe(true);
  });

  it("si la base falla, sigue en memoria y avisa sin loguear la IP", async () => {
    const queryRaw = vi.fn().mockRejectedValue(new Error("conexión caída"));
    const { checkRateLimit } = await load({ secret: "s".repeat(32), db: { $queryRaw: queryRaw } });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const scope = `caida-${Date.now()}`;

    const results = [];
    for (let i = 0; i < 3; i++) results.push(await checkRateLimit({ ...rule, scope, ip: "198.51.100.77" }));

    expect(queryRaw).toHaveBeenCalledTimes(3);
    expect(results.map((r) => r.ok)).toEqual([true, true, false]);
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain("198.51.100.77");
  });

  it("cuenta juntas las IPv6 del mismo /64", async () => {
    const { checkRateLimit } = await load();
    const scope = `ipv6-${Date.now()}`;
    const one = { limit: 1, windowMs: 60_000, scope };
    expect((await checkRateLimit({ ...one, ip: "2001:db8:1:2::1" })).ok).toBe(true);
    expect((await checkRateLimit({ ...one, ip: "2001:db8:1:2:ffff::9" })).ok).toBe(false);
    expect((await checkRateLimit({ ...one, ip: "2001:db8:1:3::1" })).ok).toBe(true);
  });

  it("rechaza reglas mal escritas", async () => {
    const { checkRateLimit } = await load();
    await expect(checkRateLimit({ scope: "Con Espacios", limit: 1, windowMs: 60_000, ip: "203.0.113.1" })).rejects.toThrow();
    await expect(checkRateLimit({ scope: "ok", limit: 0, windowMs: 60_000, ip: "203.0.113.1" })).rejects.toThrow();
    await expect(checkRateLimit({ scope: "ok", limit: 1, windowMs: 10, ip: "203.0.113.1" })).rejects.toThrow();
  });
});
