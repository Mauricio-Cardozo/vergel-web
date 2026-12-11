import { describe, expect, it } from "vitest";
import { FakeErp } from "@/lib/erp/fake";
import { ErpUnavailableError, OutOfStockError, type ErpProduct } from "@/lib/erp/types";

const products: ErpProduct[] = [
  { sku: "A", name: "Almendras", price: 1000, listPrice: null, stock: 3, unit: "unidad" },
  { sku: "B", name: "Yerba", price: 2000, listPrice: null, stock: 0, unit: "unidad" },
];

describe("sistema de gestión simulado", () => {
  it("descuenta lo reservado del stock disponible", async () => {
    const erp = new FakeErp({ products });
    await erp.reserveStock("p1", [{ sku: "A", quantity: 2 }]);
    expect(await erp.getStock("A")).toBe(1);
  });

  it("no deja reservar más de lo que hay", async () => {
    const erp = new FakeErp({ products });
    await expect(erp.reserveStock("p1", [{ sku: "A", quantity: 4 }])).rejects.toBeInstanceOf(OutOfStockError);
    await expect(erp.reserveStock("p2", [{ sku: "B", quantity: 1 }])).rejects.toBeInstanceOf(OutOfStockError);
  });

  it("libera la reserva", async () => {
    const erp = new FakeErp({ products });
    const { reservationId } = await erp.reserveStock("p1", [{ sku: "A", quantity: 3 }]);
    await erp.releaseReservation(reservationId);
    expect(await erp.getStock("A")).toBe(3);
  });

  it("registra la venta una sola vez aunque se reintente", async () => {
    const erp = new FakeErp({ products });
    const { reservationId } = await erp.reserveStock("p1", [{ sku: "A", quantity: 2 }]);
    const input = { orderId: "p1", reservationId, lines: [{ sku: "A", quantity: 2, unitPrice: 1000 }], total: 2000 };
    const first = await erp.commitSale(input);
    const second = await erp.commitSale(input);
    expect(second.saleId).toBe(first.saleId);
    expect(await erp.getStock("A")).toBe(1);
  });

  it("puede simular una caída", async () => {
    const erp = new FakeErp({ products, failureRate: 1 });
    await expect(erp.getProducts()).rejects.toBeInstanceOf(ErpUnavailableError);
  });
});
