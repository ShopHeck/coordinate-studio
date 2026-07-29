import { z } from "zod";

export const addCartItemSchema = z.object({
  designProjectId: z.string().uuid(),
}).strict();

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(10),
  expectedVersion: z.number().int().positive(),
}).strict();

export const removeCartItemSchema = z.object({
  expectedVersion: z.number().int().positive(),
}).strict();

export const checkoutRequestSchema = z.object({
  email: z.string().trim().email().max(320),
  fulfillmentMethod: z.literal("SHIPPING").default("SHIPPING"),
}).strict();

export const cancelCheckoutSchema = z.object({
  orderId: z.string().uuid(),
}).strict();

export const checkoutIdempotencyKeySchema = z.string().uuid();

export type PricedCartLine = {
  quantity: number;
  unitPriceCents: number;
};

export function calculateCartSubtotal(lines: PricedCartLine[]) {
  return lines.reduce((total, line) => {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new Error("INVALID_QUANTITY");
    if (!Number.isSafeInteger(line.unitPriceCents) || line.unitPriceCents < 0) throw new Error("INVALID_PRICE");
    const lineTotal = line.quantity * line.unitPriceCents;
    if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(total + lineTotal)) {
      throw new Error("CART_TOTAL_OVERFLOW");
    }
    return total + lineTotal;
  }, 0);
}

export function normalizeCurrency(currency: string) {
  const normalized = currency.toLowerCase();
  if (!/^[a-z]{3}$/.test(normalized)) throw new Error("INVALID_CURRENCY");
  return normalized;
}
