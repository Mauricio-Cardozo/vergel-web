// Contrato con el sistema de gestión (fuente de verdad de precio y stock).
// La web solo habla con esta interfaz: cuando se elija el sistema real, se
// escribe su conector y el resto del código no cambia.

export type SaleUnit = "unidad" | "kg";

export interface ErpProduct {
  sku: string;
  name: string;
  /** Precio final con IVA, en pesos. */
  price: number;
  /** Precio de lista anterior, si hay una oferta. */
  listPrice: number | null;
  /** Unidades (o kilos si es a granel) disponibles para vender. */
  stock: number;
  unit: SaleUnit;
}

export interface StockLine {
  sku: string;
  quantity: number;
}

export interface SaleLine extends StockLine {
  unitPrice: number;
}

export interface CommitSaleInput {
  /** Id del pedido web: sirve de clave para no registrar la venta dos veces. */
  orderId: string;
  reservationId: string | null;
  lines: SaleLine[];
  total: number;
}

export interface ErpClient {
  readonly name: string;
  getProducts(): Promise<ErpProduct[]>;
  getStock(sku: string): Promise<number>;
  /** Aparta stock para un pedido. Falla con OutOfStockError si no alcanza. */
  reserveStock(orderId: string, lines: StockLine[]): Promise<{ reservationId: string }>;
  releaseReservation(reservationId: string): Promise<void>;
  /** Registra la venta (y su factura) en el sistema. Idempotente por orderId. */
  commitSale(input: CommitSaleInput): Promise<{ saleId: string }>;
}

export class ErpUnavailableError extends Error {
  constructor(message = "El sistema de gestión no responde") {
    super(message);
    this.name = "ErpUnavailableError";
  }
}

export class OutOfStockError extends Error {
  constructor(public readonly skus: string[]) {
    super(`Sin stock suficiente: ${skus.join(", ")}`);
    this.name = "OutOfStockError";
  }
}
