"use client";

import { ShoppingBag } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";

export default function CartButton() {
  const { count, open } = useCart();
  const label = count === 0 ? "Abrir carrito, vacío" : `Abrir carrito, ${count} ${count === 1 ? "producto" : "productos"}`;
  return (
    <button type="button" onClick={open} className="btn-primary relative" aria-label={label}>
      <ShoppingBag size={20} aria-hidden />
      <span className="hidden sm:inline">Carrito</span>
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full border-2 border-ink bg-mustard text-sm font-bold text-ink"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}
