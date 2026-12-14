import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv/parse";
import type { AdminProduct } from "@/lib/manual/admin";
import { orderExportRangeSchema, ordersCsv, productsCsv, PRODUCT_COLUMNS } from "@/lib/manual/export";
import { diffImport, readImportTable, type CurrentProduct } from "@/lib/manual/import";

const updatedAt = new Date("2026-12-14T12:05:00Z");

function manualProduct(sku: string, over: Partial<NonNullable<AdminProduct["manual"]>> = {}, reserved = 0): AdminProduct {
  const manual = { name: `Producto ${sku}`, price: "1234.50", listPrice: null, stock: "12", unit: "unidad", active: true, updatedAt, updatedBy: "admin", ...over };
  return {
    sku,
    name: manual.name,
    slug: sku.toLowerCase(),
    manual,
    reserved,
    available: Math.max(0, Number(manual.stock) - reserved),
    flags: [],
  };
}

const products: AdminProduct[] = [
  manualProduct("00123", { name: "Almendras; peladas \"premium\"", listPrice: "1500.00" }, 2),
  manualProduct("VG-002", { name: "=HYPERLINK(\"x\")", price: "2500.00", stock: "1.5", unit: "kg" }),
  manualProduct("VG-003", { name: "-Pasas", price: "0.00", active: false }),
  { sku: "VG-004", name: "Ficha sin precio", slug: "vg-004", manual: null, reserved: 0, available: null, flags: ["sin-precio"] },
];

describe("productsCsv", () => {
  const text = productsCsv(products, true);

  it("sale con BOM, ';', coma decimal y fechas de Argentina", () => {
    expect(text.startsWith("﻿sku;nombre;precio;precio_lista;stock;reservado;disponible;unidad;activo;en_sanity;actualizado;actualizado_por\r\n")).toBe(true);
    const { records } = parseCsv(text);
    expect(records[0].cells).toEqual([...PRODUCT_COLUMNS]);
    expect(records[1].cells).toEqual([
      "00123",
      'Almendras; peladas "premium"',
      "1234,50",
      "1500,00",
      "12",
      "2",
      "10",
      "unidad",
      "sí",
      "sí",
      "14/12/2026 09:05",
      "admin",
    ]);
    expect(records[2].cells.slice(2, 5)).toEqual(["2500,00", "", "1,5"]);
    expect(records[4].cells).toEqual(["VG-004", "Ficha sin precio", "", "", "", "0", "", "", "", "sí", "", ""]);
  });

  it("neutraliza celdas que Excel tomaría como fórmula", () => {
    const { records } = parseCsv(text);
    expect(records[2].cells[1]).toBe("'=HYPERLINK(\"x\")");
    expect(records[3].cells[1]).toBe("'-Pasas");
  });

  it("la importación lee nuestra propia exportación sin cambiar nada", () => {
    const table = readImportTable(text);
    expect(table.errors).toEqual([]);
    expect(table.mapping.ignored).toEqual(["reservado", "disponible", "activo", "en_sanity", "actualizado", "actualizado_por"]);
    const current = new Map<string, CurrentProduct>(
      products.flatMap((p) => (p.manual ? [[p.sku, { ...p.manual }] as const] : [])),
    );
    const diff = diffImport(table.rows, current, null);
    expect(diff.ops).toEqual([]);
    expect(diff.unchanged).toBe(3);
    // La ficha sin precio vuelve sin precio ni stock: se ignora.
    expect(diff.skipped).toBe(1);
    expect(table.rows.find((r) => r.sku === "VG-002")?.name).toBe('=HYPERLINK("x")');
  });

  it("si Sanity falló, en_sanity queda vacío", () => {
    const { records } = parseCsv(productsCsv(products.slice(0, 1), false));
    expect(records[1].cells[9]).toBe("");
  });
});

describe("ordersCsv", () => {
  it("resume los productos y lleva los datos del cliente", () => {
    const { records } = parseCsv(
      ordersCsv([
        {
          number: 42,
          createdAt: new Date("2026-12-01T23:30:00Z"),
          status: "PAID",
          deliveryMethod: "DELIVERY",
          total: "5000.00",
          customerName: "+Ana",
          customerPhone: "+5493794000000",
          items: [
            { name: "Almendras", quantity: "2.000" },
            { name: "Nueces", quantity: "0.500" },
          ],
        },
      ]),
    );
    expect(records[0].cells).toEqual(["numero", "fecha", "estado", "entrega", "total", "productos", "nombre", "telefono"]);
    expect(records[1].cells).toEqual([
      "42",
      "01/12/2026 20:30",
      "Pagado",
      "Envío",
      "5000,00",
      "2 × Almendras | 0,5 × Nueces",
      "'+Ana",
      "'+5493794000000",
    ]);
  });
});

describe("orderExportRangeSchema", () => {
  const now = new Date("2026-12-14T15:00:00Z");
  const schema = orderExportRangeSchema(now);

  it("sin fechas: los últimos 30 días hasta hoy en Argentina", () => {
    const r = schema.parse({ desde: null, hasta: null });
    expect(r.hasta).toBe("2026-12-14");
    expect(r.desde).toBe("2026-11-15");
    expect(r.to.toISOString()).toBe("2026-12-15T03:00:00.000Z");
  });

  it("rango con días incluidos y hora de Argentina", () => {
    const r = schema.parse({ desde: "2026-12-01", hasta: "2026-12-01" });
    expect(r.from.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-12-02T03:00:00.000Z");
  });

  it("rechaza fechas inválidas, al revés o rangos de más de 90 días", () => {
    expect(schema.safeParse({ desde: "2026-02-30", hasta: null }).success).toBe(false);
    expect(schema.safeParse({ desde: "14/12/2026", hasta: null }).success).toBe(false);
    expect(schema.safeParse({ desde: "2026-12-10", hasta: "2026-12-01" }).success).toBe(false);
    expect(schema.safeParse({ desde: "2026-09-01", hasta: "2026-12-14" }).success).toBe(false);
    expect(schema.safeParse({ desde: "2026-09-16", hasta: "2026-12-14" }).success).toBe(true);
  });
});
