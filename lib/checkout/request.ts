import { z } from "zod";
import { cartSchema } from "@/lib/cart/schema";
import { customerSchema } from "./schema";

export const checkoutRequestSchema = z.object({
  lines: cartSchema.min(1, "El carrito está vacío"),
  customer: customerSchema,
});

export type CheckoutRequest = z.output<typeof checkoutRequestSchema>;
