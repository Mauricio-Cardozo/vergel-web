import { describe, expect, it } from "vitest";
import {
  SESSION_IDLE_MS,
  SESSION_MAX_AGE_MS,
  SESSION_TOUCH_MS,
  createSessionToken,
  hashSessionToken,
  isWellFormedToken,
  sessionCookieOptions,
  sessionProblem,
  shouldTouchSession,
} from "@/lib/admin/session";

describe("token de sesión", () => {
  it("son 32 bytes al azar en base64url", () => {
    const token = createSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(createSessionToken()).not.toBe(token);
  });

  it("en la base se guarda su sha256, nunca el token", () => {
    const token = createSessionToken();
    const id = hashSessionToken(token);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(id).not.toContain(token);
    expect(hashSessionToken(token)).toBe(id);
    expect(hashSessionToken(createSessionToken())).not.toBe(id);
  });

  it("descarta cookies con otra forma antes de ir a la base", () => {
    expect(isWellFormedToken(createSessionToken())).toBe(true);
    expect(isWellFormedToken(undefined)).toBe(false);
    expect(isWellFormedToken("")).toBe(false);
    expect(isWellFormedToken("v1.1765000000000.firma")).toBe(false);
    expect(isWellFormedToken(`${createSessionToken()}x`)).toBe(false);
    expect(isWellFormedToken("a".repeat(42) + "=")).toBe(false);
  });
});

describe("validez de la sesión", () => {
  const now = new Date("2026-12-14T15:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const valid = { revokedAt: null, expiresAt: new Date(now.getTime() + 60_000), lastSeenAt: now, userActive: true };

  it("sirve si no se cerró, no venció, se usó hace poco y la cuenta está activa", () => {
    expect(sessionProblem(valid, now)).toBeNull();
    expect(sessionProblem({ ...valid, lastSeenAt: ago(SESSION_IDLE_MS - 1000) }, now)).toBeNull();
  });

  it("rechaza una sesión cerrada", () => {
    expect(sessionProblem({ ...valid, revokedAt: ago(1000) }, now)).toBe("revoked");
  });

  it("rechaza una sesión vencida (8 horas desde que entró)", () => {
    expect(sessionProblem({ ...valid, expiresAt: now }, now)).toBe("expired");
    expect(sessionProblem({ ...valid, expiresAt: ago(1) }, now)).toBe("expired");
    expect(SESSION_MAX_AGE_MS).toBe(8 * 3_600_000);
  });

  it("rechaza una sesión sin uso por 2 horas", () => {
    expect(sessionProblem({ ...valid, lastSeenAt: ago(SESSION_IDLE_MS) }, now)).toBe("idle");
    expect(SESSION_IDLE_MS).toBe(2 * 3_600_000);
  });

  it("rechaza la sesión de una cuenta desactivada", () => {
    expect(sessionProblem({ ...valid, userActive: false }, now)).toBe("inactive_user");
  });

  it("guarda el último uso a lo sumo cada 5 minutos", () => {
    expect(shouldTouchSession(ago(SESSION_TOUCH_MS - 1000), now)).toBe(false);
    expect(shouldTouchSession(ago(SESSION_TOUCH_MS), now)).toBe(true);
  });
});

describe("cookie de sesión", () => {
  it("es httpOnly, strict, solo para /admin y dura 8 horas", () => {
    expect(sessionCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: "strict",
      path: "/admin",
      maxAge: 8 * 3600,
    });
  });
});
