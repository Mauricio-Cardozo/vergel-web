import seed from "@/data/seed/erp.json";
import {
  ErpUnavailableError,
  OutOfStockError,
  type CommitSaleInput,
  type ErpClient,
  type ErpProduct,
  type StockLine,
} from "./types";

interface FakeOptions {
  /** Probabilidad (0 a 1) de que cada llamada falle, para probar "a confirmar". */
  failureRate?: number;
  /** Demora en milisegundos de cada llamada. */
  latencyMs?: number;
  products?: ErpProduct[];
}

// Sistema de gestión simulado en memoria. Sirve para desarrollar y probar
// mientras no esté elegido el real. No es seguro entre instancias: la
// protección contra la sobreventa vive en la base (StockCache).
export class FakeErp implements ErpClient {
  readonly name = "simulado";
  private products: Map<string, ErpProduct>;
  private reservations = new Map<string, StockLine[]>();
  private sales = new Map<string, string>();
  private counter = 0;

  constructor(private readonly options: FakeOptions = {}) {
    const base = options.products ?? (seed as ErpProduct[]);
    this.products = new Map(base.map((p) => [p.sku, { ...p }]));
  }

  private async simulate(): Promise<void> {
    if (this.options.latencyMs) await new Promise((r) => setTimeout(r, this.options.latencyMs));
    if (this.options.failureRate && Math.random() < this.options.failureRate) {
      throw new ErpUnavailableError();
    }
  }

  private reserved(sku: string): number {
    let total = 0;
    for (const lines of this.reservations.values()) {
      for (const line of lines) if (line.sku === sku) total += line.quantity;
    }
    return total;
  }

  async getProducts(): Promise<ErpProduct[]> {
    await this.simulate();
    return [...this.products.values()].map((p) => ({ ...p, stock: p.stock - this.reserved(p.sku) }));
  }

  async getStock(sku: string): Promise<number> {
    await this.simulate();
    const product = this.products.get(sku);
    return product ? product.stock - this.reserved(sku) : 0;
  }

  async reserveStock(orderId: string, lines: StockLine[]): Promise<{ reservationId: string }> {
    await this.simulate();
    const missing = lines
      .filter((l) => (this.products.get(l.sku)?.stock ?? 0) - this.reserved(l.sku) < l.quantity)
      .map((l) => l.sku);
    if (missing.length > 0) throw new OutOfStockError(missing);
    const reservationId = `res-${orderId}`;
    this.reservations.set(reservationId, lines);
    return { reservationId };
  }

  async releaseReservation(reservationId: string): Promise<void> {
    await this.simulate();
    this.reservations.delete(reservationId);
  }

  async commitSale(input: CommitSaleInput): Promise<{ saleId: string }> {
    await this.simulate();
    const existing = this.sales.get(input.orderId);
    if (existing) return { saleId: existing };
    if (input.reservationId) this.reservations.delete(input.reservationId);
    for (const line of input.lines) {
      const product = this.products.get(line.sku);
      if (product) product.stock = Math.max(0, product.stock - line.quantity);
    }
    const saleId = `venta-${++this.counter}`;
    this.sales.set(input.orderId, saleId);
    return { saleId };
  }
}
