// Stock cargado a mano (ERP_MODE=manual) contra un Postgres real. Corre solo
// si existe TEST_DATABASE_URL, como test/integration/checkout.test.ts.
// Mercado Pago se simula: no sale nada a internet.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;

vi.mock("@/lib/payments/mercadopago", () => ({
  createPreference: vi.fn(async (order: { id: string }) => ({ id: `pref-${order.id}`, initPoint: "https://mp.test/pagar" })),
  getPayment: vi.fn(),
  verifyWebhookSignature: vi.fn(),
}));

describe.skipIf(!url)("stock manual con base real", () => {
  type Db = typeof import("@/lib/db");
  type Store = typeof import("@/lib/manual/store");
  let db: NonNullable<Db["db"]>;
  let applyProductPatches: Store["applyProductPatches"];
  let ManualErp: typeof import("@/lib/erp/manual")["ManualErp"];
  let getErp: typeof import("@/lib/erp")["getErp"];
  let mp: typeof import("@/lib/payments/mercadopago");
  let createOrder: typeof import("@/lib/orders/create")["createOrder"];
  let processPayment: typeof import("@/lib/orders/payment")["processPayment"];
  let batches: typeof import("@/lib/manual/batches");
  let importer: typeof import("@/lib/manual/import");

  const previousMode = process.env.ERP_MODE;
  const customer = { fullName: "Ana Pérez", phone: "3794010000", deliveryMethod: "PICKUP" as const };
  const panel = { source: "panel" as const, actor: "admin", mirrorStockCache: true };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.ERP_MODE = "manual";
    db = (await import("@/lib/db")).db!;
    ({ applyProductPatches } = await import("@/lib/manual/store"));
    ({ ManualErp } = await import("@/lib/erp/manual"));
    ({ getErp } = await import("@/lib/erp"));
    mp = await import("@/lib/payments/mercadopago");
    ({ createOrder } = await import("@/lib/orders/create"));
    ({ processPayment } = await import("@/lib/orders/payment"));
    batches = await import("@/lib/manual/batches");
    importer = await import("@/lib/manual/import");
  }, 30_000);

  beforeEach(async () => {
    await db.$executeRawUnsafe(
      'TRUNCATE "OrderItem", "Order", "StockCache", "ProcessedWebhook", "SyncLog", "ManualProduct", "ProductChange", "ManualSale", "ImportBatch" RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    if (previousMode === undefined) delete process.env.ERP_MODE;
    else process.env.ERP_MODE = previousMode;
    await db?.$disconnect();
  });

  const patch = (patches: Parameters<Store["applyProductPatches"]>[1], options = panel) =>
    db.$transaction((tx) => applyProductPatches(tx, patches, options));
  const manual = (sku: string) => db.manualProduct.findUniqueOrThrow({ where: { sku } });
  const cache = (sku: string) => db.stockCache.findUniqueOrThrow({ where: { sku } });
  const history = (sku: string) =>
    db.productChange.findMany({ where: { sku }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const sale = (orderId: string, sku: string, quantity: number) => ({
    orderId,
    reservationId: null,
    lines: [{ sku, quantity, unitPrice: 100 }],
    total: 100 * quantity,
  });

  it("usa el conector manual con ERP_MODE=manual", () => {
    expect(getErp().name).toBe("manual");
  });

  it("la edición actualiza StockCache sin tocar lo reservado y anota el historial", async () => {
    const created = await patch([{ sku: "T-1", name: "Almendras", price: "1000", stock: "10", unit: "unidad" }]);
    expect(created).toMatchObject({ created: 1, updated: 0, unchanged: 0 });
    expect((await cache("T-1")).reserved.toNumber()).toBe(0);

    // Un pedido pendiente apartó 3.
    await db.stockCache.update({ where: { sku: "T-1" }, data: { reserved: 3 } });

    const updated = await patch([{ sku: "T-1", price: "1200.00", stock: "8.5", listPrice: "1500.00" }]);
    expect(updated).toMatchObject({ created: 0, updated: 1, changes: 3 });

    const row = await cache("T-1");
    expect(row.price.toNumber()).toBe(1200);
    expect(row.listPrice?.toNumber()).toBe(1500);
    expect(row.stock.toNumber()).toBe(8.5);
    expect(row.reserved.toNumber()).toBe(3);

    const product = await manual("T-1");
    expect(product.updatedBy).toBe("admin");
    expect(product.stock.toNumber()).toBe(8.5);

    const changes = await history("T-1");
    expect(changes.map((c) => [c.field, c.oldValue, c.newValue, c.source])).toEqual([
      ["price", null, "1000.00", "panel"],
      ["stock", null, "10", "panel"],
      ["price", "1000.00", "1200.00", "panel"],
      ["listPrice", null, "1500.00", "panel"],
      ["stock", "10", "8.5", "panel"],
    ]);

    // Guardar lo mismo no escribe nada.
    expect(await patch([{ sku: "T-1", price: "1200", stock: "8.500" }])).toMatchObject({ unchanged: 1, changes: 0 });
  });

  it("lo inactivo o sin precio no se vende y queda en 0 en la copia", async () => {
    await patch([
      { sku: "T-1", name: "Yerba", price: "2000", stock: "5" },
      { sku: "T-2", name: "Té", price: "900", stock: "7" },
    ]);
    await db.stockCache.update({ where: { sku: "T-1" }, data: { reserved: 2 } });

    await patch([{ sku: "T-1", active: false }, { sku: "T-2", price: "0" }]);

    const erp = new ManualErp(db);
    expect(await erp.getProducts()).toEqual([]);
    expect(await erp.getStock("T-1")).toBe(0);
    const t1 = await cache("T-1");
    expect(t1.stock.toNumber()).toBe(0);
    expect(t1.reserved.toNumber()).toBe(2);
    expect((await cache("T-2")).stock.toNumber()).toBe(0);
    // Lo cargado no se pierde.
    expect((await manual("T-1")).stock.toNumber()).toBe(5);

    await patch([{ sku: "T-1", active: true }]);
    expect(await erp.getProducts()).toEqual([
      { sku: "T-1", name: "Yerba", price: 2000, listPrice: null, stock: 5, unit: "unidad" },
    ]);
    expect((await cache("T-1")).stock.toNumber()).toBe(5);
  });

  it("sin copiar a StockCache (modo simulado) no toca la copia", async () => {
    await patch([{ sku: "T-1", name: "Maní", price: "500", stock: "3" }], { ...panel, mirrorStockCache: false });
    expect(await db.stockCache.count()).toBe(0);
  });

  it("commitSale descuenta una sola vez aunque se llame dos veces", async () => {
    await patch([{ sku: "T-1", name: "Avena", price: "100", stock: "5", unit: "kg" }]);
    const erp = new ManualErp(db);

    const [first, second] = await Promise.all([erp.commitSale(sale("pedido-1", "T-1", 2)), erp.commitSale(sale("pedido-1", "T-1", 2))]);
    const third = await erp.commitSale(sale("pedido-1", "T-1", 2));
    expect(second.saleId).toBe(first.saleId);
    expect(third.saleId).toBe(first.saleId);

    expect((await manual("T-1")).stock.toNumber()).toBe(3);
    expect(await db.manualSale.count()).toBe(1);
    const sales = (await history("T-1")).filter((c) => c.source === "venta-web");
    expect(sales.map((c) => [c.oldValue, c.newValue, c.actor, c.reference])).toEqual([["5", "3", "tienda web", "pedido-1"]]);

    // Otro pedido sí descuenta, y a granel acepta decimales.
    await erp.commitSale(sale("pedido-2", "T-1", 1.25));
    expect((await manual("T-1")).stock.toNumber()).toBe(1.75);
  });

  it("commitSale nunca deja el stock negativo y lo deja anotado", async () => {
    await patch([{ sku: "T-1", name: "Chía", price: "100", stock: "1" }]);
    await new ManualErp(db).commitSale(sale("pedido-3", "T-1", 3));

    expect((await manual("T-1")).stock.toNumber()).toBe(0);
    const last = (await history("T-1")).at(-1)!;
    expect([last.oldValue, last.newValue]).toEqual(["1", "0"]);
    expect(last.note).toContain("faltaron 2");
    const alert = await db.syncLog.findFirstOrThrow({ where: { operation: "sale-shortfall" } });
    expect(alert.status).toBe("ERROR");
    expect(alert.message).toContain("T-1");
  });

  it("checkout y pago con ERP_MODE=manual descuentan el stock cargado a mano", async () => {
    // VG-001 tiene ficha en la semilla de contenido; el precio y el stock son los manuales.
    await patch([{ sku: "VG-001", name: "Leche de almendras", price: "2500", stock: "6" }]);

    const { orderId } = await createOrder({ lines: [{ sku: "VG-001", quantity: 2 }], customer });
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.total.toNumber()).toBe(5000);
    expect((await cache("VG-001")).reserved.toNumber()).toBe(2);

    vi.mocked(mp.getPayment).mockResolvedValue({
      id: "2001",
      status: "approved",
      externalReference: orderId,
      amount: 5000,
      currency: "ARS",
    });
    expect(await processPayment("2001")).toBe("paid");

    const paid = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(paid.status).toBe("PAID");
    expect(paid.erpSaleId).toBe(`manual-${orderId}`);
    expect((await manual("VG-001")).stock.toNumber()).toBe(4);
    const row = await cache("VG-001");
    expect(row.stock.toNumber()).toBe(4);
    expect(row.reserved.toNumber()).toBe(0);

    // El mismo aviso otra vez no descuenta de nuevo.
    expect(await processPayment("2001")).toBe("duplicate");
    expect((await manual("VG-001")).stock.toNumber()).toBe(4);
  });

  async function previewBatch(text: string, now = new Date()) {
    const table = importer.readImportTable(text);
    const current = new Map(
      (await db.manualProduct.findMany()).map((p) => [
        p.sku,
        { name: p.name, price: p.price.toFixed(2), listPrice: p.listPrice?.toFixed(2) ?? null, stock: p.stock.toString(), unit: p.unit },
      ]),
    );
    const diff = importer.diffImport(table.rows, current, null);
    const summary = importer.buildSummary({ fileName: "lista.csv", encoding: "utf-8" }, table, diff);
    return { id: await batches.createImportBatch({ actor: "admin", fileName: "lista.csv", ops: diff.ops, summary, now }), summary };
  }

  it("un lote de importación se aplica una sola vez y no toca lo que no está en el archivo", async () => {
    await patch([{ sku: "Z-9", name: "No viene en el archivo", price: "700", stock: "5" }]);
    await db.stockCache.update({ where: { sku: "Z-9" }, data: { reserved: 1 } });
    const { id, summary } = await previewBatch("sku;nombre;precio;stock\r\nN-1;Pasas;300;2\r\nN-2;Nueces;500,50;1,5\r\n");
    expect(summary.created).toHaveLength(2);
    expect(await db.manualProduct.count()).toBe(1);

    const options = { actor: "admin", confirmed: false, mirrorStockCache: true };
    const [first, second] = await Promise.allSettled([batches.applyImportBatch(id, options), batches.applyImportBatch(id, options)]);
    const results = [first, second];
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "applied" });

    expect((await manual("N-2")).price.toFixed(2)).toBe("500.50");
    expect((await cache("N-2")).stock.toNumber()).toBe(1.5);
    expect(await history("N-1")).toEqual([
      expect.objectContaining({ field: "price", source: "csv", reference: id }),
      expect.objectContaining({ field: "stock", source: "csv", reference: id }),
    ]);
    // Z-9 sigue igual, con su reserva.
    expect((await manual("Z-9")).stock.toNumber()).toBe(5);
    expect((await manual("Z-9")).active).toBe(true);
    expect((await cache("Z-9")).reserved.toNumber()).toBe(1);

    await expect(batches.applyImportBatch(id, options)).rejects.toMatchObject({ code: "applied" });
    expect(await db.productChange.count({ where: { reference: id } })).toBe(4);
    expect((await batches.getImportBatch(id))?.appliedBy).toBe("admin");
  });

  it("un lote vencido o con avisos sin confirmar no se aplica", async () => {
    await patch([{ sku: "A-1", name: "Almendras", price: "1000", stock: "5" }]);
    const past = new Date(Date.now() - 31 * 60_000);
    const old = await previewBatch("sku;precio\r\nA-1;1100\r\n", past);
    await expect(
      batches.applyImportBatch(old.id, { actor: "admin", confirmed: true, mirrorStockCache: true }),
    ).rejects.toMatchObject({ code: "expired" });
    expect((await manual("A-1")).price.toFixed(2)).toBe("1000.00");
    expect((await batches.getImportBatch(old.id))?.appliedAt).toBeNull();

    const jump = await previewBatch("sku;precio\r\nA-1;5000\r\n");
    expect(jump.summary.warningCount).toBe(1);
    await expect(
      batches.applyImportBatch(jump.id, { actor: "admin", confirmed: false, mirrorStockCache: true }),
    ).rejects.toMatchObject({ code: "needs_confirmation" });
    expect((await manual("A-1")).price.toFixed(2)).toBe("1000.00");
    await batches.applyImportBatch(jump.id, { actor: "admin", confirmed: true, mirrorStockCache: true });
    expect((await manual("A-1")).price.toFixed(2)).toBe("5000.00");

    await expect(
      batches.applyImportBatch("cnoexiste000000000000000", { actor: "admin", confirmed: true, mirrorStockCache: true }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});
