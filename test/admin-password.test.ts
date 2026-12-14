import { describe, expect, it } from "vitest";
import { hashPassword, secretsMatch, verifyDummyPassword, verifyPassword } from "@/lib/admin/password";

const PASSWORD = "una frase larga de prueba";

describe("contraseñas del panel", () => {
  it("guarda un hash scrypt que se describe solo, sin la contraseña", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(hash).toMatch(/^scrypt\$32768\$8\$3\$[A-Za-z0-9+/]+={0,2}\$[A-Za-z0-9+/]+={0,2}$/);
    expect(hash).not.toContain(PASSWORD);
    const [, , , , salt, key] = hash.split("$");
    expect(Buffer.from(salt, "base64")).toHaveLength(16);
    expect(Buffer.from(key, "base64")).toHaveLength(32);
  });

  it("usa una sal distinta cada vez", async () => {
    expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));
  });

  it("acepta la contraseña correcta y rechaza otra", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(await verifyPassword(PASSWORD, hash)).toBe(true);
    expect(await verifyPassword("una frase larga de prueba ", hash)).toBe(false);
    expect(await verifyPassword("otra contraseña cualquiera", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("la misma letra escrita de dos formas da el mismo resultado", async () => {
    const composed = "contraseña con eñe";
    const decomposed = "contraseña con eñe";
    const hash = await hashPassword(composed);
    expect(await verifyPassword(decomposed, hash)).toBe(true);
  });

  it("nunca acepta un hash mal formado o adulterado", async () => {
    const hash = await hashPassword(PASSWORD);
    const [, n, r, p, salt, key] = hash.split("$");
    const broken = [
      "",
      "texto cualquiera",
      PASSWORD,
      `bcrypt$${n}$${r}$${p}$${salt}$${key}`,
      `scrypt$${n}$${r}$${p}$${salt}`,
      `scrypt$${n}$${r}$${p}$${salt}$${key}$extra`,
      `scrypt$1000$${r}$${p}$${salt}$${key}`, // N no es potencia de 2
      `scrypt$${2 ** 24}$${r}$${p}$${salt}$${key}`, // N enorme
      `scrypt$${n}$0$${p}$${salt}$${key}`,
      `scrypt$${n}$${r}$99$${salt}$${key}`,
      `scrypt$${n}$${r}$${p}$no*es*base64$${key}`,
      `scrypt$${n}$${r}$${p}$${salt}$AAAA`, // hash demasiado corto
      `scrypt$${n}$${r}$${p}$QUJD$${key}`, // sal demasiado corta
      `scrypt$${n}$${r}$${p}$${salt}$${Buffer.alloc(32).toString("base64")}`, // otro hash
    ];
    for (const stored of broken) {
      expect(await verifyPassword(PASSWORD, stored)).toBe(false);
    }
  });

  it("la verificación de relleno siempre da false", async () => {
    expect(await verifyDummyPassword(PASSWORD)).toBe(false);
    expect(await verifyDummyPassword("")).toBe(false);
  });

  it("compara secretos sin cortar antes", () => {
    expect(secretsMatch("clave-de-instalacion-larga", "clave-de-instalacion-larga")).toBe(true);
    expect(secretsMatch("clave-de-instalacion-larg", "clave-de-instalacion-larga")).toBe(false);
    expect(secretsMatch("", "clave-de-instalacion-larga")).toBe(false);
  });
});
