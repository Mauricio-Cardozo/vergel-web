// Freno al acaparamiento de stock con pedidos impagos. Corre solo si existe
// TEST_DATABASE_URL. Mercado Pago se simula: no sale nada a internet.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;

vi.mock("@/lib/payments/mercadopago", () => ({
  createPreference: vi.fn(async (order: { id: string }) => ({ id: `pref-${order.id}`, initPoint: "https://mp.test/pagar" })),
  getPayment: vi.fn(),
  verifyWebhookSignature: vi.fn(),
}));

describe.skipIf(!url)("pedidos impagos por teléfono y por IP", () => {
  type Db = typeof import("@/lib/db");
  type Orders = typeof import("@/lib/orders/create");
  let db: NonNullable<Db["db"]>;
  let createOrder: Orders["createOrder"];
  let CheckoutError: Orders["CheckoutError"];
  let guardPendingOrders: Orders["guardPendingOrders"];
  let phoneKey: Orders["phoneKey"];

  const lines = [{ sku: "VG-001", quantity: 1 }];
  const customer = (phone: string) => ({ fullName: "Ana Pérez", phone, deliveryMethod: "PICKUP" as const });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.RATE_LIMIT_SECRET = "secreto-de-prueba-para-los-limites-123456";
    db = (await import("@/lib/db")).db!;
    ({ createOrder, CheckoutError, guardPendingOrders, phoneKey } = await import("@/lib/orders/create"));
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe(
      'TRUNCATE "OrderItem", "Order", "StockCache", "ProcessedWebhook", "SyncLog", "RateLimitBucket" RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  const reserved = async () => (await db.stockCache.findUniqueOrThrow({ where: { sku: "VG-001" } })).reserved.toNumber();

  async function rejection(promise: Promise<unknown>) {
    const error = await promise.then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(CheckoutError);
    return error as InstanceType<Orders["CheckoutError"]>;
  }

  it("rechaza el tercer pedido impago del mismo teléfono, escrito de otra forma", async () => {
    await createOrder({ lines, customer: customer("3794010000") });
    await createOrder({ lines, customer: customer("03794010000") });

    const error = await rejection(createOrder({ lines, customer: customer("+5493794010000") }));
    expect(error.code).toBe("too_many_orders");
    expect(error.message).toMatch(/^Ya tenés pedidos esperando el pago/);
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
    expect(await db.order.count()).toBe(2);
    expect(await reserved()).toBe(2);

    // Otro teléfono no se ve afectado.
    await createOrder({ lines, customer: customer("3794020000") });
  });

  it("un pedido pagado, vencido o cancelado no cuenta", async () => {
    const a = await createOrder({ lines, customer: customer("3794010000") });
    const b = await createOrder({ lines, customer: customer("3794010000") });
    await expect(createOrder({ lines, customer: customer("3794010000") })).rejects.toBeInstanceOf(CheckoutError);

    await db.order.update({ where: { id: a.orderId }, data: { status: "PAID" } });
    const c = await createOrder({ lines, customer: customer("3794010000") });

    // Reserva vencida aunque la tarea programada todavía no lo haya marcado EXPIRED.
    await db.order.update({ where: { id: b.orderId }, data: { reservationExpiresAt: new Date(Date.now() - 60_000) } });
    const d = await createOrder({ lines, customer: customer("3794010000") });
    await expect(createOrder({ lines, customer: customer("3794010000") })).rejects.toBeInstanceOf(CheckoutError);

    await db.order.update({ where: { id: c.orderId }, data: { status: "EXPIRED" } });
    await db.order.update({ where: { id: d.orderId }, data: { status: "CANCELLED" } });
    await createOrder({ lines, customer: customer("3794010000") });
    await createOrder({ lines, customer: customer("3794010000") });
  });

  it("con pedidos simultáneos del mismo teléfono pasan solo 2", async () => {
    // Se prueba la parte que corre en la transacción del pedido (como la prueba de
    // compras simultáneas de checkout.test.ts): el resto de createOrder no compite.
    const phone = phoneKey("3794030000");
    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        db.$transaction(async (tx) => {
          await guardPendingOrders(tx, phone);
          await tx.order.create({
            data: {
              customerName: "Ana Pérez",
              customerPhone: "3794030000",
              deliveryMethod: "PICKUP",
              subtotal: 2200,
              shippingCost: 0,
              total: 2200,
              reservationExpiresAt: new Date(Date.now() + 30 * 60_000),
            },
          });
        }),
      ),
    );
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(2);
    const rejected = attempts.filter((a) => a.status === "rejected");
    expect(rejected.every((a) => a.reason instanceof CheckoutError && a.reason.code === "too_many_orders")).toBe(true);
    expect(await db.order.count()).toBe(2);
  });

  it("corta el sexto pedido de la hora desde la misma IP sin guardar la IP", async () => {
    const ip = "203.0.113.60";
    for (let i = 0; i < 5; i++) {
      await createOrder({ lines, customer: customer(`37940500${i}0`) }, { ip });
    }
    const error = await rejection(createOrder({ lines, customer: customer("3794059990") }, { ip }));
    expect(error.code).toBe("too_many_orders");
    expect(error.message).toMatch(/muchos pedidos desde tu conexión/);
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
    expect(await db.order.count()).toBe(5);

    // Desde otra IP se puede seguir comprando.
    await createOrder({ lines, customer: customer("3794059990") }, { ip: "198.51.100.61" });

    const keys = (await db.rateLimitBucket.findMany()).map((r) => r.key);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((k) => k.startsWith("order-hour:") && !k.includes(ip))).toBe(true);
  });
});
