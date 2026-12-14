import "server-only";
import type { AdminUser, Prisma, PrismaClient } from "@/lib/generated/prisma/client";
import type { AdminRole } from "@/lib/generated/prisma/enums";
import { recordAudit, type AuditActor } from "./audit";
import { hashPassword, verifyDummyPassword, verifyPassword } from "./password";
import { USERNAME_PATTERN } from "./schemas";
import {
  SESSION_IDLE_MS,
  SESSION_MAX_AGE_MS,
  SESSION_TOUCH_MS,
  createSessionToken,
  hashSessionToken,
  isWellFormedToken,
  sessionProblem,
  shouldTouchSession,
} from "./session";

// Cuentas del panel: login, primera cuenta, sesiones y gestión de usuarios.
// No depende de Next (cookies, redirect): las acciones del servidor lo llaman
// y las pruebas lo usan contra una base real.

/** Quién está usando el panel. Es lo que devuelve requireAdmin(). */
export interface AdminIdentity {
  userId: string;
  username: string;
  displayName: string;
  role: "OWNER" | "STAFF";
}

export interface CurrentSession {
  sessionId: string;
  identity: AdminIdentity;
}

/** Error con un mensaje pensado para mostrarle a quien usa el panel. */
export class AdminActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminActionError";
  }
}

/** Fallos seguidos que traban la cuenta y por cuánto tiempo. */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MS = 15 * 60_000;
// Las sesiones vencidas se borran después de 30 días.
const SESSION_RETENTION_MS = 30 * 24 * 60 * 60_000;

type Tx = Prisma.TransactionClient;

const toIdentity = (u: Pick<AdminUser, "id" | "username" | "displayName" | "role">): AdminIdentity => ({
  userId: u.id,
  username: u.username,
  displayName: u.displayName,
  role: u.role,
});

const actorOf = (u: { id: string; username: string }): AuditActor => ({ userId: u.id, username: u.username });

// En un login fallido se guarda el usuario que se intentó solo si tiene forma de
// usuario: si alguien escribió la contraseña en ese campo, no queda en el registro.
const attemptedUsername = (username: string) => (USERNAME_PATTERN.test(username) ? username : "(no válido)");

async function openSession(tx: Tx, userId: string, token: string, userAgent: string | null, now: Date) {
  return tx.adminSession.create({
    data: {
      id: hashSessionToken(token),
      userId,
      createdAt: now,
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_MS),
      userAgent: userAgent ? userAgent.slice(0, 80) : null,
    },
    select: { id: true },
  });
}

// ── Login ───────────────────────────────────────────────────────────────

export type LoginResult =
  | { ok: true; token: string; identity: AdminIdentity }
  | { ok: false; reason: "invalid" | "locked" };

interface LoginInput {
  /** Ya normalizado: sin espacios y en minúsculas. */
  username: string;
  password: string;
  /** Navegador y sistema, sin IP. */
  userAgent: string | null;
}

/** Con 5 intentos fallidos se traba 15 minutos y el contador vuelve a cero. */
async function lockIfExhausted(db: PrismaClient, userId: string, now: Date): Promise<void> {
  await db.adminUser.updateMany({
    where: { id: userId, failedLoginCount: { gte: MAX_FAILED_LOGINS } },
    data: { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + LOCK_MS) },
  });
}

/**
 * Reserva un intento antes de calcular el hash: suma 1 al contador solo si la
 * cuenta no está trabada y no llegó a 5. Así ni con pedidos en paralelo se
 * prueban más de 5 contraseñas por bloqueo. Un acierto vuelve el contador a cero.
 */
async function reserveAttempt(db: PrismaClient, userId: string, now: Date): Promise<boolean> {
  const { count } = await db.adminUser.updateMany({
    where: {
      id: userId,
      failedLoginCount: { lt: MAX_FAILED_LOGINS },
      OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
    },
    data: { failedLoginCount: { increment: 1 } },
  });
  if (count === 1) return true;
  // Si llegó a 5 sin bloqueo (intentos en curso o que quedaron a medias), se traba
  // ahora: así una cuenta nunca queda trabada para siempre.
  await lockIfExhausted(db, userId, now);
  return false;
}

/**
 * Verifica usuario y contraseña y abre una sesión. Responde lo mismo si el
 * usuario no existe, si está desactivado o si la contraseña no coincide.
 */
export async function authenticate(db: PrismaClient, input: LoginInput, now = new Date()): Promise<LoginResult> {
  const user = await db.adminUser.findUnique({ where: { username: input.username } });
  const fail = async (actor: AuditActor, reason: string, result: LoginResult) => {
    await recordAudit(db, { actor, action: "auth.login_failed", entity: "session", detail: { reason } });
    return result;
  };

  if (!user) {
    await verifyDummyPassword(input.password);
    return fail({ userId: null, username: attemptedUsername(input.username) }, "unknown_user", {
      ok: false,
      reason: "invalid",
    });
  }
  if (!(await reserveAttempt(db, user.id, now))) {
    return fail(actorOf(user), "locked", { ok: false, reason: "locked" });
  }
  if (!(await verifyPassword(input.password, user.passwordHash))) {
    await lockIfExhausted(db, user.id, now);
    return fail(actorOf(user), "bad_password", { ok: false, reason: "invalid" });
  }
  if (!user.active) {
    return fail(actorOf(user), "inactive", { ok: false, reason: "invalid" });
  }

  const token = createSessionToken();
  await db.$transaction(async (tx) => {
    await tx.adminUser.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
    });
    const session = await openSession(tx, user.id, token, input.userAgent, now);
    await recordAudit(tx, { actor: actorOf(user), action: "auth.login", entity: "session", entityId: session.id });
  });
  await purgeOldSessions(db, now);
  return { ok: true, token, identity: toIdentity(user) };
}

async function purgeOldSessions(db: PrismaClient, now: Date): Promise<void> {
  try {
    await db.adminSession.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - SESSION_RETENTION_MS) } } });
  } catch (error) {
    console.error("[admin] no se pudieron borrar sesiones viejas:", errorSummary(error));
  }
}

// ── Primera cuenta ──────────────────────────────────────────────────────

interface SetupInput {
  username: string;
  displayName: string;
  password: string;
  userAgent: string | null;
}

class SetupClosed extends Error {}

/** true si todavía no hay ninguna cuenta (entonces se puede crear la primera). */
export async function needsSetup(db: PrismaClient): Promise<boolean> {
  return (await db.adminUser.count()) === 0;
}

/**
 * Crea la primera cuenta (dueño) y le abre una sesión. Solo funciona si no hay
 * ninguna cuenta; dos pedidos simultáneos no pueden crear dos.
 */
export async function setupFirstOwner(
  db: PrismaClient,
  input: SetupInput,
  now = new Date(),
): Promise<{ ok: true; token: string; identity: AdminIdentity } | { ok: false }> {
  // El hash se calcula antes de abrir la transacción, que así dura milisegundos.
  const passwordHash = await hashPassword(input.password);
  const token = createSessionToken();
  try {
    const user = await db.$transaction(async (tx) => {
      // Candado de la transacción: los pedidos simultáneos esperan acá de a uno
      // y el siguiente ya ve la cuenta creada.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7426001)`;
      if ((await tx.adminUser.count()) > 0) throw new SetupClosed();
      const created = await tx.adminUser.create({
        data: {
          username: input.username,
          displayName: input.displayName,
          passwordHash,
          role: "OWNER",
          lastLoginAt: now,
        },
      });
      await openSession(tx, created.id, token, input.userAgent, now);
      await recordAudit(tx, {
        actor: actorOf(created),
        action: "auth.setup",
        entity: "user",
        entityId: created.id,
        detail: { role: "OWNER" },
      });
      return created;
    });
    return { ok: true, token, identity: toIdentity(user) };
  } catch (error) {
    if (error instanceof SetupClosed) return { ok: false };
    throw error;
  }
}

// ── Sesiones ────────────────────────────────────────────────────────────

/**
 * Busca la sesión del token. Solo sirve si no se cerró, no venció, se usó en
 * las últimas 2 horas y la cuenta sigue activa. Guarda el último uso cada 5 minutos.
 */
export async function findSession(db: PrismaClient, token: string, now = new Date()): Promise<CurrentSession | null> {
  if (!isWellFormedToken(token)) return null;
  const id = hashSessionToken(token);
  const session = await db.adminSession.findUnique({
    where: { id },
    select: {
      revokedAt: true,
      expiresAt: true,
      lastSeenAt: true,
      user: { select: { id: true, username: true, displayName: true, role: true, active: true } },
    },
  });
  if (!session || sessionProblem({ ...session, userActive: session.user.active }, now)) return null;
  if (shouldTouchSession(session.lastSeenAt, now)) {
    await db.adminSession.updateMany({
      where: { id, revokedAt: null, lastSeenAt: { lt: new Date(now.getTime() - SESSION_TOUCH_MS) } },
      data: { lastSeenAt: now },
    });
  }
  return { sessionId: id, identity: toIdentity(session.user) };
}

/** Salir: cierra la sesión del token en la base. */
export async function endSession(db: PrismaClient, token: string, now = new Date()): Promise<void> {
  if (!isWellFormedToken(token)) return;
  const id = hashSessionToken(token);
  await db.$transaction(async (tx) => {
    const session = await tx.adminSession.findUnique({
      where: { id },
      select: { user: { select: { id: true, username: true } } },
    });
    if (!session) return;
    const { count } = await tx.adminSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } });
    if (count === 0) return;
    await recordAudit(tx, { actor: actorOf(session.user), action: "auth.logout", entity: "session", entityId: id });
  });
}

/** Sesiones abiertas de todas las cuentas, la más usada recientemente primero. */
export function listOpenSessions(db: PrismaClient, now = new Date()) {
  return db.adminSession.findMany({
    where: {
      revokedAt: null,
      expiresAt: { gt: now },
      lastSeenAt: { gt: new Date(now.getTime() - SESSION_IDLE_MS) },
      user: { active: true },
    },
    orderBy: { lastSeenAt: "desc" },
    take: 100,
    select: {
      id: true,
      createdAt: true,
      lastSeenAt: true,
      userAgent: true,
      user: { select: { username: true, displayName: true } },
    },
  });
}

// ── Gestión de cuentas (solo dueños) ────────────────────────────────────

export function listAdminUsers(db: PrismaClient) {
  return db.adminUser.findMany({
    orderBy: [{ active: "desc" }, { username: "asc" }],
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      active: true,
      lastLoginAt: true,
      lockedUntil: true,
    },
  });
}

/**
 * Corre el cambio con un candado: dos dueños tocando cuentas a la vez esperan
 * de a uno. Adentro vuelve a comprobar que quien lo pide sigue siendo dueño y
 * está activo (pudo cambiar desde que cargó la página).
 */
async function asOwner<T>(db: PrismaClient, actor: AdminIdentity, change: (tx: Tx, owner: AdminUser) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7426002)`;
    const owner = await tx.adminUser.findUnique({ where: { id: actor.userId } });
    if (!owner?.active || owner.role !== "OWNER") {
      throw new AdminActionError("Solo una cuenta de dueño activa puede hacer esto.");
    }
    return change(tx, owner);
  });
}

async function findTarget(tx: Tx, userId: string): Promise<AdminUser> {
  const user = await tx.adminUser.findUnique({ where: { id: userId } });
  if (!user) throw new AdminActionError("No encontramos esa cuenta.");
  return user;
}

const countActiveOwners = (tx: Tx) => tx.adminUser.count({ where: { role: "OWNER", active: true } });
const LAST_OWNER = "Tiene que quedar al menos un dueño activo.";

export async function createAdminUser(
  db: PrismaClient,
  actor: AdminIdentity,
  input: { username: string; displayName: string; role: AdminRole; password: string },
): Promise<{ id: string }> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await asOwner(db, actor, async (tx, owner) => {
      if (await tx.adminUser.findUnique({ where: { username: input.username }, select: { id: true } })) {
        throw new AdminActionError("Ya hay una cuenta con ese usuario.");
      }
      const user = await tx.adminUser.create({
        data: { username: input.username, displayName: input.displayName, role: input.role, passwordHash },
        select: { id: true, username: true },
      });
      await recordAudit(tx, {
        actor: actorOf(owner),
        action: "user.create",
        entity: "user",
        entityId: user.id,
        detail: { username: user.username, role: input.role },
      });
      return { id: user.id };
    });
  } catch (error) {
    // Por si el usuario se creó por otro camino entre la verificación y el alta.
    if ((error as { code?: unknown }).code === "P2002") throw new AdminActionError("Ya hay una cuenta con ese usuario.");
    throw error;
  }
}

/** Cambia nombre y rol. Nadie se quita el rol de dueño a sí mismo y siempre queda un dueño activo. */
export async function updateAdminUser(
  db: PrismaClient,
  actor: AdminIdentity,
  input: { userId: string; displayName: string; role: AdminRole },
): Promise<void> {
  await asOwner(db, actor, async (tx, owner) => {
    const target = await findTarget(tx, input.userId);
    const demoting = target.role === "OWNER" && input.role !== "OWNER";
    if (demoting && target.id === owner.id) {
      throw new AdminActionError("No podés quitarte el rol de dueño. Pedíselo a otro dueño.");
    }
    if (demoting && target.active && (await countActiveOwners(tx)) <= 1) throw new AdminActionError(LAST_OWNER);

    const changed: string[] = [];
    if (target.displayName !== input.displayName) changed.push("displayName");
    if (target.role !== input.role) changed.push("role");
    if (changed.length === 0) return;

    await tx.adminUser.update({
      where: { id: target.id },
      data: { displayName: input.displayName, role: input.role },
    });
    await recordAudit(tx, {
      actor: actorOf(owner),
      action: "user.update",
      entity: "user",
      entityId: target.id,
      // El nombre es de una persona: se anota que cambió, no cuál era.
      detail: {
        username: target.username,
        changed,
        ...(target.role !== input.role ? { role: { from: target.role, to: input.role } } : {}),
      },
    });
  });
}

/** Desactivar corta todas las sesiones de la cuenta. Nadie se desactiva a sí mismo. */
export async function setAdminUserActive(
  db: PrismaClient,
  actor: AdminIdentity,
  input: { userId: string; active: boolean },
  now = new Date(),
): Promise<void> {
  await asOwner(db, actor, async (tx, owner) => {
    const target = await findTarget(tx, input.userId);
    if (target.active === input.active) return;
    if (!input.active) {
      if (target.id === owner.id) throw new AdminActionError("No podés desactivar tu propia cuenta.");
      if (target.role === "OWNER" && (await countActiveOwners(tx)) <= 1) throw new AdminActionError(LAST_OWNER);
    }

    await tx.adminUser.update({
      where: { id: target.id },
      data: input.active ? { active: true, failedLoginCount: 0, lockedUntil: null } : { active: false },
    });
    const closed = input.active
      ? 0
      : (await tx.adminSession.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: now } }))
          .count;
    await recordAudit(tx, {
      actor: actorOf(owner),
      action: input.active ? "user.reactivate" : "user.deactivate",
      entity: "user",
      entityId: target.id,
      detail: input.active ? { username: target.username } : { username: target.username, sessionsClosed: closed },
    });
  });
}

/** Un dueño le pone una contraseña nueva a otra cuenta: la destraba y cierra sus sesiones. */
export async function resetAdminPassword(
  db: PrismaClient,
  actor: AdminIdentity,
  input: { userId: string; password: string },
  now = new Date(),
): Promise<void> {
  const passwordHash = await hashPassword(input.password);
  await asOwner(db, actor, async (tx, owner) => {
    const target = await findTarget(tx, input.userId);
    if (target.id === owner.id) throw new AdminActionError("Para cambiar tu contraseña usá la página Cuenta.");
    await tx.adminUser.update({
      where: { id: target.id },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
    });
    const { count } = await tx.adminSession.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: now },
    });
    await recordAudit(tx, {
      actor: actorOf(owner),
      action: "user.password_reset",
      entity: "user",
      entityId: target.id,
      detail: { username: target.username, sessionsClosed: count },
    });
  });
}

/** Un dueño cierra una sesión cualquiera (por ejemplo, la de un celular perdido). */
export async function revokeAdminSession(
  db: PrismaClient,
  actor: AdminIdentity,
  sessionId: string,
  now = new Date(),
): Promise<void> {
  await asOwner(db, actor, async (tx, owner) => {
    const session = await tx.adminSession.findUnique({
      where: { id: sessionId },
      select: { revokedAt: true, user: { select: { username: true } } },
    });
    if (!session) throw new AdminActionError("No encontramos esa sesión.");
    if (session.revokedAt) return;
    await tx.adminSession.update({ where: { id: sessionId }, data: { revokedAt: now } });
    await recordAudit(tx, {
      actor: actorOf(owner),
      action: "session.revoke",
      entity: "session",
      entityId: sessionId,
      detail: { username: session.user.username },
    });
  });
}

/**
 * Cada uno cambia su contraseña dando la actual. Cierra sus otras sesiones y
 * deja abierta la que está usando.
 */
export async function changeOwnPassword(
  db: PrismaClient,
  current: CurrentSession,
  input: { currentPassword: string; newPassword: string },
  now = new Date(),
): Promise<"ok" | "wrong_password"> {
  const user = await db.adminUser.findUnique({
    where: { id: current.identity.userId },
    select: { id: true, username: true, passwordHash: true, active: true },
  });
  if (!user?.active) throw new AdminActionError("Tu cuenta no está activa.");
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) return "wrong_password";

  const passwordHash = await hashPassword(input.newPassword);
  await db.$transaction(async (tx) => {
    await tx.adminUser.update({ where: { id: user.id }, data: { passwordHash } });
    const { count } = await tx.adminSession.updateMany({
      where: { userId: user.id, revokedAt: null, id: { not: current.sessionId } },
      data: { revokedAt: now },
    });
    await recordAudit(tx, {
      actor: actorOf(user),
      action: "user.password_change",
      entity: "user",
      entityId: user.id,
      detail: { sessionsClosed: count },
    });
  });
  return "ok";
}

/** Para los logs del servidor: tipo y código del error, sin datos de la consulta. */
export function errorSummary(error: unknown): string {
  if (!(error instanceof Error)) return "error";
  const code = (error as { code?: unknown }).code;
  const firstLine = error.message.split("\n")[0].slice(0, 160);
  return [error.name, typeof code === "string" ? code : null, firstLine].filter(Boolean).join(" ");
}
