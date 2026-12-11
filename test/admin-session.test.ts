import { describe, expect, it } from "vitest";
import { checkPassword, createSessionToken, verifySessionToken } from "@/lib/admin/session";

const SECRET = "un-secreto-de-sesion-largo-de-32-caracteres!";

describe("sesión del panel", () => {
  it("acepta una sesión recién creada", () => {
    expect(verifySessionToken(createSessionToken(SECRET), SECRET)).toBe(true);
  });

  it("rechaza una sesión vencida", () => {
    const token = createSessionToken(SECRET, Date.now() - 9 * 3_600_000);
    expect(verifySessionToken(token, SECRET)).toBe(false);
  });

  it("rechaza si alguien estira el vencimiento", () => {
    const [v, , sig] = createSessionToken(SECRET).split(".");
    expect(verifySessionToken(`${v}.${Date.now() + 10 ** 10}.${sig}`, SECRET)).toBe(false);
  });

  it("rechaza una firma hecha con otro secreto o basura", () => {
    expect(verifySessionToken(createSessionToken("otro-secreto-cualquiera-de-32-caracteres"), SECRET)).toBe(false);
    expect(verifySessionToken("cualquier.cosa.rara", SECRET)).toBe(false);
    expect(verifySessionToken(undefined, SECRET)).toBe(false);
  });

  it("compara la contraseña", () => {
    expect(checkPassword("contraseña-buena", "contraseña-buena")).toBe(true);
    expect(checkPassword("contraseña-mala", "contraseña-buena")).toBe(false);
  });
});
