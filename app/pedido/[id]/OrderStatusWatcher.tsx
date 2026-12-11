"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCart } from "@/components/cart/CartProvider";

const MAX_CHECKS = 20;
const INTERVAL_MS = 4000;

/** Si el pago todavía no llegó, vuelve a pedir la página un rato. Si ya se pagó, vacía el carrito. */
export default function OrderStatusWatcher({ status }: { status: "PENDING" | "PAID" | "EXPIRED" | "CANCELLED" }) {
  const router = useRouter();
  const { clear } = useCart();

  useEffect(() => {
    if (status === "PAID") clear();
  }, [status, clear]);

  useEffect(() => {
    if (status !== "PENDING") return;
    let checks = 0;
    const timer = setInterval(() => {
      checks++;
      if (checks > MAX_CHECKS) clearInterval(timer);
      else router.refresh();
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [status, router]);

  return null;
}
