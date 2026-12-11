"use client";

import { useEffect, useState } from "react";
import type { CartLine, CartQuote } from "@/lib/cart/schema";

type QuoteState =
  | { status: "idle" | "loading"; quote: CartQuote | null }
  | { status: "ready"; quote: CartQuote }
  | { status: "error"; quote: CartQuote | null };

/** Pide al servidor los precios y el stock actuales del carrito. */
export function useCartQuote(lines: CartLine[], enabled: boolean) {
  const [state, setState] = useState<QuoteState>({ status: "idle", quote: null });
  const key = JSON.stringify(lines);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setState((prev) => ({ status: "loading", quote: prev.quote }));
      fetch("/api/cart/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: JSON.parse(key) as CartLine[] }),
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(String(res.status));
          const quote = (await res.json()) as CartQuote;
          setState({ status: "ready", quote });
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setState((prev) => ({ status: "error", quote: prev.quote }));
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, enabled]);

  return state;
}
