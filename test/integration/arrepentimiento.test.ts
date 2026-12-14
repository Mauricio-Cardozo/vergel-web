// Botón de arrepentimiento contra un Postgres real (solo si existe TEST_DATABASE_URL).
// Toca únicamente la tabla RevocationRequest, así que puede correr junto a las
// pruebas del checkout.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CODE_PATTERN } from "@/lib/revocation/code";

// El panel: sesión simulada (lib/admin/auth usa cookies de Next) y revalidación sin efecto.
const requireAdmin = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/admin/auth", () => ({ requireAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("botón de arrepentimiento con base real", () => {
  type Db = typeof import("@/lib/db");
  let db: NonNullable<Db["db"]>;
  let createRevocationRequest: typeof import("@/lib/revocation/create")["createRevocationRequest"];
  let POST: typeof import("@/app/api/arrepentimiento/route")["POST"];

  // Cada prueba con su IP para no chocar con el límite de pedidos.
  let ip = 10;
  const request = (body: unknown) =>
    new Request("http://localhost/api/arrepentimiento", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${ip++}` },
      body: JSON.stringify(body),
    });

  const input = { name: "Ana Pérez", contact: "3794010000" };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = (await import("@/lib/db")).db!;
    ({ createRevocationRequest } = await import("@/lib/revocation/create"));
    ({ POST } = await import("@/app/api/arrepentimiento/route"));
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "RevocationRequest"');
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  it("guarda el pedido y devuelve el código en el momento", async () => {
    const response = await POST(
      request({ orderNumber: "N.º 125", name: "Ana Pérez", contact: "379 401-0000", message: "Me arrepentí" }),
    );
    expect(response.status).toBe(201);
    const { code } = (await response.json()) as { code: string };
    expect(code).toMatch(CODE_PATTERN);

    const row = await db.revocationRequest.findUniqueOrThrow({ where: { code } });
    expect(row).toMatchObject({
      orderNumber: 125,
      name: "Ana Pérez",
      contact: "3794010000",
      message: "Me arrepentí",
      status: "NUEVA",
      resolvedAt: null,
    });
  });

  it("responde lo mismo exista o no el pedido", async () => {
    const order = await POST(request({ ...input, orderNumber: 999_999 }));
    const noOrder = await POST(request(input));
    for (const response of [order, noOrder]) {
      expect(response.status).toBe(201);
      expect(Object.keys((await response.json()) as object)).toEqual(["code"]);
    }
    expect(await db.revocationRequest.count()).toBe(2);
  });

  it("si el código ya existe, genera otro", async () => {
    await createRevocationRequest(input, () => "ARR-AAAAA");
    const codes = ["ARR-AAAAA", "ARR-BBBBB"];
    const { code } = await createRevocationRequest(input, () => codes.shift()!);
    expect(code).toBe("ARR-BBBBB");
    expect(await db.revocationRequest.count()).toBe(2);
  });

  it("rechaza datos inválidos sin guardar nada", async () => {
    const response = await POST(request({ name: "", contact: "llamame", orderNumber: "abc" }));
    expect(response.status).toBe(400);
    expect(await db.revocationRequest.count()).toBe(0);
  });

  describe("panel", () => {
    const form = (id: string) => {
      const data = new FormData();
      data.set("id", id);
      return data;
    };

    it("marca un pedido como resuelto", async () => {
      const { resolveRevocation } = await import("@/app/admin/(panel)/arrepentimientos/actions");
      const { code } = await createRevocationRequest({ ...input });
      const { id } = await db.revocationRequest.findUniqueOrThrow({ where: { code } });
      await resolveRevocation(form(id));
      const row = await db.revocationRequest.findUniqueOrThrow({ where: { id } });
      expect(row.status).toBe("RESUELTA");
      expect(row.resolvedAt).toBeInstanceOf(Date);
    });

    it("sin sesión no toca nada", async () => {
      const { resolveRevocation } = await import("@/app/admin/(panel)/arrepentimientos/actions");
      const { code } = await createRevocationRequest({ ...input });
      const { id } = await db.revocationRequest.findUniqueOrThrow({ where: { code } });
      requireAdmin.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
      await expect(resolveRevocation(form(id))).rejects.toThrow("NEXT_REDIRECT");
      const row = await db.revocationRequest.findUniqueOrThrow({ where: { id } });
      expect(row.status).toBe("NUEVA");
    });

    it("ignora un id inválido", async () => {
      const { resolveRevocation } = await import("@/app/admin/(panel)/arrepentimientos/actions");
      await expect(resolveRevocation(form("no-es-un-id"))).resolves.toBeUndefined();
    });
  });
});
