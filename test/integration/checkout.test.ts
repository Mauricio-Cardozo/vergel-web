// Pruebas contra un Postgres real. Corren solo si existe TEST_DATABASE_URL
// (en la CI hay un servicio de Postgres; en local, cualquier base vacía con
// el esquema aplicado). Mercado Pago se simula: no sale nada a internet.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;

vi.mock("@/lib/payments/mercadopago", () => ({
  createPreference: vi.fn(async (order: { id: string }) => ({ id: `pref-${order.id}`, initPoint: "https://mp.test/pagar" })),
  getPayment: vi.fn(),
  verifyWebhookSignature: vi.fn(),
}));

describe.skipIf(!url)("checkout con base real", () => {
  type Db = typeof import("@/lib/db");
  let db: NonNullable<Db["db"]>;
  let mp: typeof import("@/lib/payments/mercadopago");
  let createOrder: typeof import("@/lib/orders/create")["createOrder"];
  let CheckoutError: typeof import("@/lib/orders/create")["CheckoutError"];
  let processPayment: typeof import("@/lib/orders/payment")["processPayment"];
  let expireStaleOrders: typeof import("@/lib/orders/expire")["expireStaleOrders"];
  let reserveStock: typeof import("@/lib/stock/reservations")["reserveStock"];

  const customer = { fullName: "Ana Pérez", phone: "3794010000", deliveryMethod: "PICKUP" as const };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = (await import("@/lib/db")).db!;
    mp = await import("@/lib/payments/mercadopago");
    ({ createOrder, CheckoutError } = await import("@/lib/orders/create"));
    ({ processPayment } = await import("@/lib/orders/payment"));
    ({ expireStaleOrders } = await import("@/lib/orders/expire"));
    ({ reserveStock } = await import("@/lib/stock/reservations"));
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe(
      'TRUNCATE "OrderItem", "Order", "StockCache", "ProcessedWebhook", "SyncLog" RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  const cache = (sku: string) => db.stockCache.findUniqueOrThrow({ where: { sku } });

  it("no vende de más con compras simultáneas", async () => {
    await db.stockCache.create({
      data: { sku: "T-1", name: "Prueba", price: 100, stock: 5, unit: "unidad", syncedAt: new Date() },
    });
    const attempts = await Promise.allSettled(
      Array.from({ length: 12 }, () =>
        db.$transaction(async (tx) => {
          const missing = await reserveStock(tx, [{ sku: "T-1", quantity: 1 }]);
          if (missing.length) throw new Error("sin stock");
        }),
      ),
    );
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(5);
    expect((await cache("T-1")).reserved.toNumber()).toBe(5);
  });

  it("crea el pedido con precios del servidor y aparta el stock", async () => {
    const { orderId, redirectUrl } = await createOrder({ lines: [{ sku: "VG-001", quantity: 2 }], customer });
    expect(redirectUrl).toBe("https://mp.test/pagar");
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    expect(order.status).toBe("PENDING");
    expect(order.total.toNumber()).toBe(4400);
    expect(order.mpPreferenceId).toBe(`pref-${orderId}`);
    expect((await cache("VG-001")).reserved.toNumber()).toBe(2);
  });

  it("rechaza si se pide más de lo que hay", async () => {
    await expect(createOrder({ lines: [{ sku: "VG-005", quantity: 4 }], customer })).rejects.toBeInstanceOf(CheckoutError);
    expect(await db.order.count()).toBe(0);
  });

  it("confirma el pago una sola vez y descuenta el stock", async () => {
    const { orderId } = await createOrder({ lines: [{ sku: "VG-001", quantity: 2 }], customer });
    vi.mocked(mp.getPayment).mockResolvedValue({
      id: "999",
      status: "approved",
      externalReference: orderId,
      amount: 4400,
      currency: "ARS",
    });
    const before = (await cache("VG-001")).stock.toNumber();

    expect(await processPayment("999")).toBe("paid");
    expect(await processPayment("999")).toBe("duplicate");

    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.status).toBe("PAID");
    expect(order.erpSaleId).toBeTruthy();
    const row = await cache("VG-001");
    expect(row.stock.toNumber()).toBe(before - 2);
    expect(row.reserved.toNumber()).toBe(0);
  });

  it("no marca pagado si el importe no coincide", async () => {
    const { orderId } = await createOrder({ lines: [{ sku: "VG-001", quantity: 1 }], customer });
    vi.mocked(mp.getPayment).mockResolvedValue({
      id: "1000",
      status: "approved",
      externalReference: orderId,
      amount: 1,
      currency: "ARS",
    });
    expect(await processPayment("1000")).toBe("mismatch");
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe("PENDING");
  });

  it("vence los pedidos impagos y devuelve el stock", async () => {
    const { orderId } = await createOrder({ lines: [{ sku: "VG-001", quantity: 3 }], customer });
    await db.order.update({ where: { id: orderId }, data: { reservationExpiresAt: new Date(Date.now() - 60 * 60_000) } });

    expect(await expireStaleOrders()).toBe(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe("EXPIRED");
    expect((await cache("VG-001")).reserved.toNumber()).toBe(0);

    // Si el pago aprobado llega tarde, se respeta: el pedido queda pagado.
    vi.mocked(mp.getPayment).mockResolvedValue({
      id: "1001",
      status: "approved",
      externalReference: orderId,
      amount: 6600,
      currency: "ARS",
    });
    expect(await processPayment("1001")).toBe("paid");
  });
});
