// Pruebas contra un Postgres real. Corren solo si existe TEST_DATABASE_URL
// (en la CI hay un servicio de Postgres; en local, cualquier base vacía con
// el esquema aplicado). Mercado Pago se simula: no sale nada a internet.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;

vi.mock("@/lib/payments/mercadopago", () => ({
  createPreference: vi.fn(async (order: { id: string }) => ({ id: `pref-${order.id}`, initPoint: "https://mp.test/pagar" })),
  getPayment: vi.fn(),
  verifyWebhookSignature: vi.fn(),
}));

// La configuración real (la semilla), salvo en las pruebas que cambian la zona de envíos.
vi.mock("@/lib/catalog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/catalog")>();
  return { ...actual, getSiteSettings: vi.fn(actual.getSiteSettings) };
});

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

  afterEach(async () => {
    vi.mocked((await import("@/lib/catalog")).getSiteSettings).mockReset();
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

  describe("zona de envíos", () => {
    const envio = {
      fullName: "Ana Pérez",
      phone: "3794010000",
      deliveryMethod: "DELIVERY" as const,
      street: "Junín",
      streetNumber: "1234",
      confirmDeliveryArea: true,
    };

    // El servidor usa su configuración: la del navegador no cuenta.
    async function withSettings(change: { deliveryNeighborhoods: string[] }) {
      const catalog = await import("@/lib/catalog");
      const settings = await catalog.getSiteSettings();
      vi.mocked(catalog.getSiteSettings).mockResolvedValue({ ...settings, shippingCost: 1500, ...change });
    }

    it("rechaza un barrio que no está en la lista del local y no aparta nada", async () => {
      await withSettings({ deliveryNeighborhoods: ["Centro", "Camba Cuá"] });
      const before = (await cache("VG-001").catch(() => null))?.reserved.toNumber() ?? 0;

      const attempt = createOrder({
        lines: [{ sku: "VG-001", quantity: 1 }],
        customer: { ...envio, deliveryNeighborhood: "Barrio inventado" },
      });
      await expect(attempt).rejects.toMatchObject({ code: "delivery_area" });
      expect(await db.order.count()).toBe(0);
      expect((await cache("VG-001").catch(() => null))?.reserved.toNumber() ?? 0).toBe(before);
    });

    it("rechaza un envío sin la confirmación de la zona aunque llegue directo", async () => {
      await withSettings({ deliveryNeighborhoods: [] });
      const attempt = createOrder({
        lines: [{ sku: "VG-001", quantity: 1 }],
        customer: { ...envio, confirmDeliveryArea: false },
      });
      await expect(attempt).rejects.toMatchObject({ code: "delivery_area" });
      expect(await db.order.count()).toBe(0);
    });

    it("guarda el barrio como figura en la lista del local", async () => {
      await withSettings({ deliveryNeighborhoods: ["Centro", "Camba Cuá"] });
      const { orderId } = await createOrder({
        lines: [{ sku: "VG-001", quantity: 2 }],
        customer: { ...envio, deliveryNeighborhood: "camba cua" },
      });
      const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
      expect(order.deliveryMethod).toBe("DELIVERY");
      expect(order.deliveryAddress).toBe("Junín 1234");
      expect(order.deliveryNeighborhood).toBe("Camba Cuá");
      expect(order.total.toNumber()).toBe(4400 + 1500);
    });

    it("sin lista de barrios no guarda el que mande el navegador", async () => {
      await withSettings({ deliveryNeighborhoods: [] });
      const { orderId } = await createOrder({
        lines: [{ sku: "VG-001", quantity: 1 }],
        customer: { ...envio, deliveryNeighborhood: "Cualquiera" },
      });
      expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).deliveryNeighborhood).toBeNull();
    });

    it("el retiro en el local no se ve afectado por la lista", async () => {
      await withSettings({ deliveryNeighborhoods: ["Centro"] });
      const { orderId } = await createOrder({ lines: [{ sku: "VG-001", quantity: 1 }], customer });
      const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
      expect(order.deliveryMethod).toBe("PICKUP");
      expect(order.deliveryNeighborhood).toBeNull();
    });
  });
});
