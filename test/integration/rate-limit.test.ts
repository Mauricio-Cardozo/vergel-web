// Límite de pedidos compartido en Postgres. Corre solo si existe TEST_DATABASE_URL.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("límite compartido con base real", () => {
  type Db = typeof import("@/lib/db");
  let db: NonNullable<Db["db"]>;
  let checkRateLimit: typeof import("@/lib/security/rate-limit")["checkRateLimit"];
  let purgeExpiredRateLimits: typeof import("@/lib/security/rate-limit")["purgeExpiredRateLimits"];

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.RATE_LIMIT_SECRET = "secreto-de-prueba-para-los-limites-123456";
    db = (await import("@/lib/db")).db!;
    ({ checkRateLimit, purgeExpiredRateLimits } = await import("@/lib/security/rate-limit"));
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "RateLimitBucket"');
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  it("con 20 pedidos simultáneos y límite 10 pasan exactamente 10", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => checkRateLimit({ scope: "prueba", ip: "203.0.113.50", limit: 10, windowMs: 60_000 })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    expect(results.filter((r) => !r.ok).every((r) => r.retryAfterSeconds > 0 && r.retryAfterSeconds <= 60)).toBe(true);
    const rows = await db.rateLimitBucket.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].count).toBe(20);
  });

  it("cuando vence la ventana arranca una nueva", async () => {
    const start = new Date("2026-12-14T12:00:00Z");
    const hit = (now: Date) => checkRateLimit({ scope: "ventana", ip: "203.0.113.51", limit: 3, windowMs: 60_000, now });

    for (let i = 0; i < 3; i++) expect((await hit(start)).ok).toBe(true);
    const blocked = await hit(new Date(start.getTime() + 15_000));
    expect(blocked).toEqual({ ok: false, retryAfterSeconds: 45 });

    const later = new Date(start.getTime() + 60_000);
    expect((await hit(later)).ok).toBe(true);
    const row = await db.rateLimitBucket.findFirstOrThrow();
    expect(row.count).toBe(1);
    expect(row.windowStart.toISOString()).toBe(later.toISOString());
    expect(row.expiresAt.toISOString()).toBe(new Date(later.getTime() + 60_000).toISOString());
  });

  it("no guarda la IP: la clave es el alcance y un HMAC", async () => {
    await checkRateLimit({ scope: "uno", ip: "203.0.113.52", limit: 5, windowMs: 60_000 });
    await checkRateLimit({ scope: "dos", ip: "203.0.113.52", limit: 5, windowMs: 60_000 });
    await checkRateLimit({ scope: "uno", ip: "2001:db8:5:6::1", limit: 5, windowMs: 60_000 });
    await checkRateLimit({ scope: "uno", ip: "2001:db8:5:6::2", limit: 5, windowMs: 60_000 });

    const rows = await db.rateLimitBucket.findMany({ orderBy: { key: "asc" } });
    // Mismo /64 de IPv6: una sola fila con dos pedidos.
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.count).sort()).toEqual([1, 1, 2]);
    for (const { key } of rows) {
      expect(key).toMatch(/^(uno|dos):[A-Za-z0-9_-]{43}$/);
      expect(key).not.toContain("203.0.113.52");
      expect(key).not.toContain("2001:db8");
    }
  });

  it("la limpieza borra solo los cupos vencidos", async () => {
    const now = new Date();
    await db.rateLimitBucket.createMany({
      data: [
        { key: "viejo:a", windowStart: new Date(now.getTime() - 120_000), count: 3, expiresAt: new Date(now.getTime() - 60_000) },
        { key: "vigente:b", windowStart: now, count: 1, expiresAt: new Date(now.getTime() + 60_000) },
      ],
    });
    expect(await purgeExpiredRateLimits(now)).toBe(1);
    expect((await db.rateLimitBucket.findMany()).map((r) => r.key)).toEqual(["vigente:b"]);
  });
});
