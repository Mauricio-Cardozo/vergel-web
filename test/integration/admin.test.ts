// Cuentas del panel contra un Postgres real. Corren solo si existe TEST_DATABASE_URL.
// Cada login cuesta un cálculo de scrypt (unos 300 ms): por eso los tiempos holgados.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("cuentas del panel con base real", { timeout: 60_000 }, () => {
  type Db = typeof import("@/lib/db");
  type Accounts = typeof import("@/lib/admin/accounts");
  let db: NonNullable<Db["db"]>;
  let accounts: Accounts;
  let hashSessionToken: (token: string) => string;

  const OWNER_PASSWORD = "clave del dueño 2026";
  const STAFF_PASSWORD = "clave de la empleada";

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = (await import("@/lib/db")).db!;
    accounts = await import("@/lib/admin/accounts");
    ({ hashSessionToken } = await import("@/lib/admin/session"));
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "AuditLog", "AdminSession", "AdminUser" RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  async function setupOwner(username = "duena") {
    const result = await accounts.setupFirstOwner(db, {
      username,
      displayName: "La Dueña",
      password: OWNER_PASSWORD,
      userAgent: "Firefox en Linux",
    });
    if (!result.ok) throw new Error("no se pudo crear la primera cuenta");
    return result;
  }

  const login = (username: string, password: string) => accounts.authenticate(db, { username, password, userAgent: null });

  async function addStaff(owner: { identity: import("@/lib/admin/accounts").AdminIdentity }, username = "empleada") {
    const { id } = await accounts.createAdminUser(db, owner.identity, {
      username,
      displayName: "La Empleada",
      role: "STAFF",
      password: STAFF_PASSWORD,
    });
    return id;
  }

  const actions = async () => (await db.auditLog.findMany({ orderBy: { createdAt: "asc" } })).map((a) => a.action);

  it("crea la primera cuenta una sola vez", async () => {
    const first = await setupOwner();
    expect(first.identity).toMatchObject({ username: "duena", displayName: "La Dueña", role: "OWNER" });
    expect(await accounts.findSession(db, first.token)).toMatchObject({ identity: { role: "OWNER" } });

    const second = await accounts.setupFirstOwner(db, {
      username: "intrusa",
      displayName: "Intrusa",
      password: "otra clave cualquiera",
      userAgent: null,
    });
    expect(second).toEqual({ ok: false });
    expect(await db.adminUser.count()).toBe(1);
    expect(await accounts.needsSetup(db)).toBe(false);
    expect(await actions()).toEqual(["auth.setup"]);
  });

  it("dos instalaciones simultáneas crean una sola cuenta", async () => {
    const results = await Promise.all(
      ["ana", "beto", "carla"].map((username) =>
        accounts.setupFirstOwner(db, { username, displayName: username, password: OWNER_PASSWORD, userAgent: null }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.adminUser.count()).toBe(1);
    expect(await db.adminSession.count()).toBe(1);
  });

  it("entra con la contraseña correcta y guarda solo el hash del token", async () => {
    await setupOwner();
    const result = await login("duena", OWNER_PASSWORD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const session = await db.adminSession.findUniqueOrThrow({ where: { id: hashSessionToken(result.token) } });
    expect(session.id).not.toBe(result.token);
    expect(session.expiresAt.getTime() - session.createdAt.getTime()).toBe(8 * 3_600_000);
    const user = await db.adminUser.findUniqueOrThrow({ where: { username: "duena" } });
    expect(user.lastLoginAt).not.toBeNull();
    expect(await accounts.findSession(db, result.token)).toMatchObject({ identity: { username: "duena" } });
  });

  it("responde igual con un usuario que no existe o una contraseña mala", async () => {
    await setupOwner();
    expect(await login("nadie", OWNER_PASSWORD)).toEqual({ ok: false, reason: "invalid" });
    expect(await login("duena", "contraseña equivocada")).toEqual({ ok: false, reason: "invalid" });
    const failed = await db.auditLog.findMany({ where: { action: "auth.login_failed" }, orderBy: { createdAt: "asc" } });
    expect(failed.map((f) => [f.username, f.userId === null, f.detail])).toEqual([
      ["nadie", true, { reason: "unknown_user" }],
      ["duena", false, { reason: "bad_password" }],
    ]);
  });

  it("traba la cuenta 15 minutos después de 5 fallos seguidos", async () => {
    await setupOwner();
    for (let i = 0; i < 5; i++) {
      expect(await login("duena", `mala ${i}`)).toEqual({ ok: false, reason: "invalid" });
    }
    // Trabada: ni la contraseña correcta entra.
    expect(await login("duena", OWNER_PASSWORD)).toEqual({ ok: false, reason: "locked" });
    const locked = await db.adminUser.findUniqueOrThrow({ where: { username: "duena" } });
    const lockMs = locked.lockedUntil!.getTime() - Date.now();
    expect(lockMs).toBeGreaterThan(14 * 60_000);
    expect(lockMs).toBeLessThanOrEqual(15 * 60_000);

    // Pasado el bloqueo, entra y el contador vuelve a cero.
    await db.adminUser.update({ where: { username: "duena" }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect((await login("duena", OWNER_PASSWORD)).ok).toBe(true);
    const after = await db.adminUser.findUniqueOrThrow({ where: { username: "duena" } });
    expect(after.failedLoginCount).toBe(0);
    expect(after.lockedUntil).toBeNull();
  });

  it("ni con pedidos en paralelo se prueban más de 5 contraseñas por bloqueo", async () => {
    await setupOwner();
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => login("duena", `mala ${i}`)));
    expect(results.filter((r) => !r.ok && r.reason === "invalid")).toHaveLength(5);
    expect(results.filter((r) => !r.ok && r.reason === "locked")).toHaveLength(5);
    expect(await login("duena", OWNER_PASSWORD)).toEqual({ ok: false, reason: "locked" });
  });

  it("un acierto reinicia la cuenta de fallos", async () => {
    await setupOwner();
    for (let i = 0; i < 4; i++) await login("duena", `mala ${i}`);
    expect((await login("duena", OWNER_PASSWORD)).ok).toBe(true);
    for (let i = 0; i < 4; i++) await login("duena", `mala ${i}`);
    expect((await login("duena", OWNER_PASSWORD)).ok).toBe(true);
  });

  it("rechaza sesiones cerradas, vencidas o sin uso", async () => {
    const owner = await setupOwner();
    const t0 = Date.now();

    // Cada 5 minutos de uso se corre el último uso; sin uso por 2 horas, se cierra.
    const later = new Date(t0 + 10 * 60_000);
    expect(await accounts.findSession(db, owner.token, later)).not.toBeNull();
    const touched = await db.adminSession.findUniqueOrThrow({ where: { id: hashSessionToken(owner.token) } });
    expect(touched.lastSeenAt.getTime()).toBe(later.getTime());
    expect(await accounts.findSession(db, owner.token, new Date(later.getTime() + 2 * 3_600_000 - 1000))).not.toBeNull();
    const fresh = await login("duena", OWNER_PASSWORD);
    if (!fresh.ok) throw new Error("login");
    expect(await accounts.findSession(db, fresh.token, new Date(t0 + 2 * 3_600_000 + 60_000))).toBeNull();

    // A las 8 horas vence aunque se use.
    const busy = await login("duena", OWNER_PASSWORD);
    if (!busy.ok) throw new Error("login");
    for (let h = 1; h < 8; h++) {
      expect(await accounts.findSession(db, busy.token, new Date(t0 + h * 3_600_000))).not.toBeNull();
    }
    expect(await accounts.findSession(db, busy.token, new Date(t0 + 8 * 3_600_000 + 60_000))).toBeNull();

    // Salir la cierra en la base: la cookie copiada ya no sirve.
    const other = await login("duena", OWNER_PASSWORD);
    if (!other.ok) throw new Error("login");
    await accounts.endSession(db, other.token);
    expect(await accounts.findSession(db, other.token)).toBeNull();
    await accounts.endSession(db, other.token); // dos veces no rompe ni registra de nuevo
    expect((await actions()).filter((a) => a === "auth.logout")).toHaveLength(1);

    // Un token inventado o con otra forma no sirve.
    expect(await accounts.findSession(db, "x".repeat(43))).toBeNull();
    expect(await accounts.findSession(db, "v1.123.firma")).toBeNull();
  });

  it("un dueño cierra la sesión de otra cuenta", async () => {
    const owner = await setupOwner();
    await addStaff(owner);
    const staff = await login("empleada", STAFF_PASSWORD);
    if (!staff.ok) throw new Error("login");
    await accounts.revokeAdminSession(db, owner.identity, hashSessionToken(staff.token));
    expect(await accounts.findSession(db, staff.token)).toBeNull();
    // La empleada no puede cerrar sesiones de otros.
    await expect(
      accounts.revokeAdminSession(db, staff.identity, hashSessionToken(owner.token)),
    ).rejects.toBeInstanceOf(accounts.AdminActionError);
    expect(await accounts.findSession(db, owner.token)).not.toBeNull();
  });

  it("una cuenta desactivada no entra y pierde sus sesiones", async () => {
    const owner = await setupOwner();
    const staffId = await addStaff(owner);
    const staff = await login("empleada", STAFF_PASSWORD);
    if (!staff.ok) throw new Error("login");
    expect(staff.identity).toMatchObject({ role: "STAFF" });

    await accounts.setAdminUserActive(db, owner.identity, { userId: staffId, active: false });
    expect(await accounts.findSession(db, staff.token)).toBeNull();
    expect(await db.adminSession.count({ where: { userId: staffId, revokedAt: null } })).toBe(0);
    expect(await login("empleada", STAFF_PASSWORD)).toEqual({ ok: false, reason: "invalid" });

    await accounts.setAdminUserActive(db, owner.identity, { userId: staffId, active: true });
    expect((await login("empleada", STAFF_PASSWORD)).ok).toBe(true);
  });

  it("una sesión abierta deja de servir si la cuenta se desactiva por otro camino", async () => {
    const owner = await setupOwner();
    await db.adminUser.update({ where: { id: owner.identity.userId }, data: { active: false } });
    expect(await accounts.findSession(db, owner.token)).toBeNull();
  });

  it("siempre queda un dueño activo", async () => {
    const owner = await setupOwner();
    const self = owner.identity;
    await expect(accounts.setAdminUserActive(db, self, { userId: self.userId, active: false })).rejects.toThrow(
      "No podés desactivar tu propia cuenta.",
    );
    await expect(
      accounts.updateAdminUser(db, self, { userId: self.userId, displayName: "La Dueña", role: "STAFF" }),
    ).rejects.toThrow(/rol de dueño/);

    // Con dos dueños, uno puede quitarle el rol al otro…
    const { id: secondId } = await accounts.createAdminUser(db, self, {
      username: "socio",
      displayName: "El Socio",
      role: "OWNER",
      password: OWNER_PASSWORD,
    });
    await accounts.updateAdminUser(db, self, { userId: secondId, displayName: "El Socio", role: "STAFF" });
    expect((await db.adminUser.findUniqueOrThrow({ where: { id: secondId } })).role).toBe("STAFF");
    // …y el que dejó de ser dueño ya no puede tocar cuentas aunque tenga la página abierta.
    const stale = { userId: secondId, username: "socio", displayName: "El Socio", role: "OWNER" as const };
    await expect(accounts.setAdminUserActive(db, stale, { userId: self.userId, active: false })).rejects.toThrow(
      /dueño activa/,
    );

    // Dos dueños desactivándose a la vez: uno solo gana y queda un dueño activo.
    await accounts.updateAdminUser(db, self, { userId: secondId, displayName: "El Socio", role: "OWNER" });
    const second = { ...stale, role: "OWNER" as const };
    const results = await Promise.allSettled([
      accounts.setAdminUserActive(db, self, { userId: secondId, active: false }),
      accounts.setAdminUserActive(db, second, { userId: self.userId, active: false }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.adminUser.count({ where: { role: "OWNER", active: true } })).toBe(1);
  });

  it("cambiar la contraseña propia cierra las otras sesiones", async () => {
    const owner = await setupOwner();
    const phone = await login("duena", OWNER_PASSWORD);
    if (!phone.ok) throw new Error("login");
    const current = await accounts.findSession(db, owner.token);
    if (!current) throw new Error("sesión");

    expect(
      await accounts.changeOwnPassword(db, current, { currentPassword: "no es esta", newPassword: "clave nueva y larga" }),
    ).toBe("wrong_password");
    expect(
      await accounts.changeOwnPassword(db, current, { currentPassword: OWNER_PASSWORD, newPassword: "clave nueva y larga" }),
    ).toBe("ok");

    expect(await accounts.findSession(db, owner.token)).not.toBeNull();
    expect(await accounts.findSession(db, phone.token)).toBeNull();
    expect((await login("duena", OWNER_PASSWORD)).ok).toBe(false);
    expect((await login("duena", "clave nueva y larga")).ok).toBe(true);
  });

  it("un dueño le pone otra contraseña a una cuenta trabada", async () => {
    const owner = await setupOwner();
    const staffId = await addStaff(owner);
    const staff = await login("empleada", STAFF_PASSWORD);
    if (!staff.ok) throw new Error("login");
    for (let i = 0; i < 5; i++) await login("empleada", `mala ${i}`);
    expect(await login("empleada", STAFF_PASSWORD)).toEqual({ ok: false, reason: "locked" });

    await accounts.resetAdminPassword(db, owner.identity, { userId: staffId, password: "otra clave para ella" });
    expect(await accounts.findSession(db, staff.token)).toBeNull();
    expect((await login("empleada", "otra clave para ella")).ok).toBe(true);
    // Para su propia contraseña, el dueño usa Cuenta (que pide la actual).
    await expect(
      accounts.resetAdminPassword(db, owner.identity, { userId: owner.identity.userId, password: "sin pedir la actual" }),
    ).rejects.toBeInstanceOf(accounts.AdminActionError);
  });

  it("no repite usuarios y registra todo sin contraseñas", async () => {
    const owner = await setupOwner();
    await addStaff(owner);
    await expect(addStaff(owner)).rejects.toThrow("Ya hay una cuenta con ese usuario.");
    await login("empleada", "una mala");
    const ok = await login("empleada", STAFF_PASSWORD);
    if (!ok.ok) throw new Error("login");
    await accounts.endSession(db, ok.token);

    expect(await actions()).toEqual([
      "auth.setup",
      "user.create",
      "auth.login_failed",
      "auth.login",
      "auth.logout",
    ]);
    const everything = JSON.stringify(await db.auditLog.findMany());
    for (const secret of [OWNER_PASSWORD, STAFF_PASSWORD, "una mala", ok.token, owner.token]) {
      expect(everything).not.toContain(secret);
    }
  });
});
