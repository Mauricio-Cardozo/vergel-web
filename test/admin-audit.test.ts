import { describe, expect, it } from "vitest";
import { describeAuditDetail, sanitizeAuditDetail } from "@/lib/admin/audit";
import { changePasswordSchema, createUserSchema, loginSchema, setActiveSchema } from "@/lib/admin/schemas";

describe("detalle de la auditoría", () => {
  it("saca claves sensibles aunque vengan anidadas", () => {
    const clean = sanitizeAuditDetail({
      username: "ana",
      password: "no-tiene-que-quedar",
      newPassword: "tampoco",
      passwordHash: "scrypt$...",
      token: "abc",
      nested: { apiKey: "x", sessionToken: "y", ok: 1 },
    });
    expect(clean).toEqual({ username: "ana", nested: { ok: 1 } });
    expect(JSON.stringify(clean)).not.toMatch(/no-tiene-que-quedar|tampoco|scrypt|abc/);
  });

  it("acota textos y listas y pasa fechas a texto", () => {
    const clean = sanitizeAuditDetail({
      note: "x".repeat(500),
      items: Array.from({ length: 50 }, (_, i) => i),
      at: new Date("2026-12-14T12:00:00Z"),
      skip: undefined,
      fn: () => 1,
    });
    expect((clean.note as string).length).toBeLessThanOrEqual(201);
    expect(clean.items).toHaveLength(20);
    expect(clean.at).toBe("2026-12-14T12:00:00.000Z");
    expect(clean).not.toHaveProperty("skip");
    expect(clean).not.toHaveProperty("fn");
  });

  it("muestra el detalle en castellano", () => {
    expect(describeAuditDetail({ username: "beto", role: { from: "STAFF", to: "OWNER" } })).toBe(
      "usuario: beto · rol: empleado → dueño",
    );
    expect(describeAuditDetail({ reason: "bad_password" })).toBe("motivo: contraseña incorrecta");
    expect(describeAuditDetail({ sku: "VG-001", price: 1500 })).toBe("sku: VG-001 · price: 1500");
    expect(describeAuditDetail(null)).toBe("");
  });
});

describe("formularios de cuentas", () => {
  const user = { username: "  Ana.Perez ", displayName: " Ana ", role: "STAFF", password: "doce-caracteres", confirm: "doce-caracteres" };

  it("normaliza el usuario a minúsculas y sin espacios", () => {
    const parsed = createUserSchema.parse(user);
    expect(parsed.username).toBe("ana.perez");
    expect(parsed.displayName).toBe("Ana");
    expect(loginSchema.parse({ username: " ANA ", password: "x" }).username).toBe("ana");
  });

  it("rechaza usuarios raros, contraseñas cortas y confirmaciones distintas", () => {
    expect(createUserSchema.safeParse({ ...user, username: "an" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...user, username: "ana pérez" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...user, username: "-ana" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...user, password: "corta", confirm: "corta" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...user, password: "x".repeat(201), confirm: "x".repeat(201) }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...user, role: "ADMIN" }).success).toBe(false);
    const mismatch = createUserSchema.safeParse({ ...user, confirm: "otra-cosa-distinta" });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0]?.message).toBe("Las dos contraseñas no coinciden.");
  });

  it("los mensajes de error están en castellano", () => {
    const result = createUserSchema.safeParse({ username: "", displayName: "", role: "", password: "", confirm: "" });
    expect(result.success).toBe(false);
    for (const issue of result.error?.issues ?? []) expect(issue.message).not.toMatch(/Invalid|expected/i);
    const bad = setActiveSchema.safeParse({ userId: "x", active: "quizas" });
    for (const issue of bad.error?.issues ?? []) expect(issue.message).not.toMatch(/Invalid|expected/i);
  });

  it("la contraseña nueva tiene que ser distinta de la actual", () => {
    const same = changePasswordSchema.safeParse({
      currentPassword: "doce-caracteres",
      password: "doce-caracteres",
      confirm: "doce-caracteres",
    });
    expect(same.success).toBe(false);
  });
});
