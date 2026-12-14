import { afterEach, describe, expect, it, vi } from "vitest";

// Variables con las que se detecta la plataforma: se limpian para que la
// máquina donde corren las pruebas no cambie el resultado.
const PLATFORM_VARS = ["VERCEL", "SITE_ID", "SITE_NAME", "TRUSTED_IP_HEADER"];

async function load(env: Record<string, string> = {}, netlifyGlobal = false) {
  for (const name of PLATFORM_VARS) vi.stubEnv(name, env[name] ?? "");
  if (netlifyGlobal) vi.stubGlobal("Netlify", { env: {} });
  vi.resetModules();
  return import("@/lib/security/client-ip");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const spoofed = {
  "x-forwarded-for": "6.6.6.6, 198.51.100.20",
  "x-real-ip": "6.6.6.7",
};

describe("IP del cliente según la plataforma", () => {
  it("en Netlify usa x-nf-client-connection-ip e ignora las que inventa el cliente", async () => {
    const { clientIp, detectPlatform } = await load({}, true);
    expect(detectPlatform()).toBe("netlify");
    const headers = new Headers({ ...spoofed, "x-nf-client-connection-ip": "203.0.113.10" });
    expect(clientIp(headers)).toBe("203.0.113.10");
  });

  it("también detecta Netlify por SITE_ID y SITE_NAME", async () => {
    const { clientIp, detectPlatform } = await load({ SITE_ID: "1d01c0c0", SITE_NAME: "vergel" });
    expect(detectPlatform()).toBe("netlify");
    expect(clientIp(new Headers({ ...spoofed, "x-nf-client-connection-ip": "203.0.113.11" }))).toBe("203.0.113.11");
  });

  it("en Netlify sin su cabecera no le cree a x-forwarded-for ni a x-real-ip", async () => {
    const { clientIp, UNKNOWN_IP } = await load({}, true);
    expect(clientIp(new Headers(spoofed))).toBe(UNKNOWN_IP);
  });

  it("en Vercel usa x-real-ip y no le cree a la cabecera de Netlify", async () => {
    const { clientIp, detectPlatform } = await load({ VERCEL: "1" });
    expect(detectPlatform()).toBe("vercel");
    const headers = new Headers({
      "x-forwarded-for": "6.6.6.6",
      "x-real-ip": "203.0.113.12",
      "x-nf-client-connection-ip": "6.6.6.8",
    });
    expect(clientIp(headers)).toBe("203.0.113.12");
  });

  it("en Vercel, si falta x-real-ip, usa x-vercel-forwarded-for", async () => {
    const { clientIp } = await load({ VERCEL: "1" });
    expect(clientIp(new Headers({ "x-vercel-forwarded-for": "203.0.113.13" }))).toBe("203.0.113.13");
  });

  it("TRUSTED_IP_HEADER manda sobre la detección", async () => {
    const { clientIp } = await load({ TRUSTED_IP_HEADER: "CF-Connecting-IP" }, true);
    const headers = new Headers({
      ...spoofed,
      "x-nf-client-connection-ip": "6.6.6.9",
      "cf-connecting-ip": "203.0.113.14",
    });
    expect(clientIp(headers)).toBe("203.0.113.14");
    expect(clientIp(new Headers(spoofed))).toBe("desconocida");
  });

  it("rechaza un TRUSTED_IP_HEADER que no es un nombre de cabecera", async () => {
    await expect(load({ TRUSTED_IP_HEADER: "x real ip" })).rejects.toThrow(/TRUSTED_IP_HEADER/);
  });

  it("sin plataforma usa x-real-ip y, si falta, el último salto de x-forwarded-for", async () => {
    const { clientIp, detectPlatform } = await load();
    expect(detectPlatform()).toBe("other");
    expect(clientIp(new Headers({ "x-real-ip": "203.0.113.15", "x-forwarded-for": "6.6.6.6" }))).toBe("203.0.113.15");
    expect(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 198.51.100.21" }))).toBe("198.51.100.21");
    expect(clientIp(new Headers())).toBe("desconocida");
  });
});

describe("validación de la IP", () => {
  it("acepta IPv4 e IPv6 y normaliza puerto, corchetes, mayúsculas e IPv4 en IPv6", async () => {
    const { normalizeIp } = await load();
    expect(normalizeIp(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(normalizeIp("203.0.113.7:51234")).toBe("203.0.113.7");
    expect(normalizeIp("2001:DB8::1")).toBe("2001:db8::1");
    expect(normalizeIp("[2001:db8::1]:443")).toBe("2001:db8::1");
    expect(normalizeIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("rechaza basura, direcciones imposibles, zonas y valores largos", async () => {
    const { normalizeIp } = await load();
    for (const value of [
      "",
      "desconocida",
      "999.1.1.1",
      "1.2.3",
      "203.0.113.7<script>",
      "203.0.113.7, 198.51.100.1",
      "fe80::1%eth0",
      "1".repeat(65),
      `2001:db8::${"0:".repeat(30)}1`,
    ]) {
      expect(normalizeIp(value), value).toBeNull();
    }
  });

  it("si la cabecera confiable trae basura, la IP queda desconocida", async () => {
    const { clientIp } = await load({}, true);
    expect(clientIp(new Headers({ "x-nf-client-connection-ip": "no-es-una-ip" }))).toBe("desconocida");
  });

  it("cuenta las IPv6 por prefijo /64 y las IPv4 por dirección", async () => {
    const { rateLimitSubject } = await load();
    expect(rateLimitSubject("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:db8:1:2:bbbb:cccc:dddd:eeee")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(rateLimitSubject("::1")).toBe("0:0:0:0::/64");
    expect(rateLimitSubject("64:ff9b::203.0.113.7")).toBe("64:ff9b:0:0::/64");
    expect(rateLimitSubject("203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitSubject("desconocida")).toBe("desconocida");
  });
});
