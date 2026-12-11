"use client";

import { cartSchema, MAX_QUANTITY, type CartLine } from "./schema";

// Carrito en localStorage: solo SKU y cantidad, validado al leer porque el
// navegador puede tener cualquier cosa guardada.
const KEY = "vergel_cart_v2";
const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedValue: CartLine[] = EMPTY;

function read(): CartLine[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  if (!raw) {
    cachedValue = EMPTY;
    return cachedValue;
  }
  try {
    const parsed = cartSchema.safeParse(JSON.parse(raw));
    cachedValue = parsed.success ? parsed.data : EMPTY;
  } catch {
    cachedValue = EMPTY;
  }
  return cachedValue;
}

function write(lines: CartLine[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // Sin localStorage (modo privado lleno): el carrito vive solo en esta pestaña.
  }
  listeners.forEach((l) => l());
}

export const cartStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  },
  getSnapshot: read,
  getServerSnapshot: () => EMPTY,

  add(sku: string, quantity = 1) {
    const lines = read();
    const existing = lines.find((l) => l.sku === sku);
    const next = existing
      ? lines.map((l) => (l.sku === sku ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + quantity) } : l))
      : [...lines, { sku, quantity: Math.min(MAX_QUANTITY, quantity) }];
    write(next);
  },
  setQuantity(sku: string, quantity: number) {
    const lines = read();
    write(
      quantity <= 0
        ? lines.filter((l) => l.sku !== sku)
        : lines.map((l) => (l.sku === sku ? { ...l, quantity: Math.min(MAX_QUANTITY, quantity) } : l)),
    );
  },
  remove(sku: string) {
    write(read().filter((l) => l.sku !== sku));
  },
  clear() {
    write([]);
  },
};
