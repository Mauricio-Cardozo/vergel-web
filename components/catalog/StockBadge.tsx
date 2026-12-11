import type { StockStatus } from "@/lib/catalog/types";

const LABELS: Record<StockStatus, { text: string; className: string }> = {
  available: { text: "Hay stock", className: "bg-olive-soft" },
  low: { text: "Quedan pocos", className: "bg-mustard-soft" },
  out: { text: "Sin stock", className: "bg-alert-soft text-alert" },
  unconfirmed: { text: "Stock a confirmar", className: "bg-paper" },
};

export default function StockBadge({ status }: { status: StockStatus }) {
  const { text, className } = LABELS[status];
  return (
    <span className={`inline-flex items-center rounded-full border-2 border-ink px-2 py-0.5 text-sm font-bold ${className}`}>
      {text}
    </span>
  );
}
