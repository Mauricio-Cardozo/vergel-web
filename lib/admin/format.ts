import type { AdminRole, OrderStatus } from "@/lib/generated/prisma/enums";

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

export const formatDate = (d: Date) => dateFormat.format(d);

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Esperando pago",
  PAID: "Pagado",
  EXPIRED: "Vencido",
  CANCELLED: "Cancelado",
};

export const STATUS_CLASS: Record<OrderStatus, string> = {
  PENDING: "bg-mustard-soft",
  PAID: "bg-olive-soft",
  EXPIRED: "bg-kraft-dark",
  CANCELLED: "bg-alert-soft",
};

export const ROLE_LABEL: Record<AdminRole, string> = {
  OWNER: "Dueño",
  STAFF: "Empleado",
};
