"use client";

import { useState } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import { MAX_QUANTITY } from "@/lib/cart/schema";
import { formatPrice } from "@/lib/format";

interface Props {
  sku: string;
  name: string;
  price: number | null;
  maxQuantity: number;
}

export default function AddToCart({ sku, name, price, maxQuantity }: Props) {
  const { add, open } = useCart();
  const [quantity, setQuantity] = useState(1);
  const limit = Math.max(0, Math.min(MAX_QUANTITY, maxQuantity));

  if (price === null || limit === 0) {
    return (
      <p className="rounded-xl border-2 border-ink bg-alert-soft p-3 font-bold text-alert">
        Ahora no lo tenemos. Escribinos y te avisamos cuando vuelva.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2" role="group" aria-label="Cantidad">
        <button
          type="button"
          className="btn-icon"
          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
          disabled={quantity <= 1}
          aria-label="Uno menos"
        >
          <Minus size={18} aria-hidden />
        </button>
        <span className="w-10 text-center text-xl font-bold tabular-nums" aria-live="polite">
          {quantity}
        </span>
        <button
          type="button"
          className="btn-icon"
          onClick={() => setQuantity((q) => Math.min(limit, q + 1))}
          disabled={quantity >= limit}
          aria-label="Uno más"
        >
          <Plus size={18} aria-hidden />
        </button>
      </div>
      <button
        type="button"
        className="btn-primary flex-1"
        onClick={() => {
          add(sku, quantity);
          open();
        }}
        aria-label={`Agregar ${quantity} de ${name} al carrito`}
      >
        <ShoppingBag size={20} aria-hidden />
        Agregar · {formatPrice(price * quantity)}
      </button>
    </div>
  );
}
