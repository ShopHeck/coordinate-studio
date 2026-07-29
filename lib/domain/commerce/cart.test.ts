import { describe, expect, it } from "vitest";

import { calculateCartSubtotal, checkoutRequestSchema, normalizeCurrency } from "@/lib/domain/commerce/cart";

describe("commerce cart rules", () => {
  it("calculates integer minor-unit totals", () => {
    expect(calculateCartSubtotal([{ quantity: 2, unitPriceCents: 6400 }, { quantity: 1, unitPriceCents: 250 }])).toBe(13_050);
  });

  it("rejects unsafe totals and malformed customer input", () => {
    expect(() => calculateCartSubtotal([{ quantity: 2, unitPriceCents: Number.MAX_SAFE_INTEGER }])).toThrow("CART_TOTAL_OVERFLOW");
    expect(checkoutRequestSchema.safeParse({ email: "not-an-email", fulfillmentMethod: "SHIPPING" }).success).toBe(false);
  });

  it("normalizes Stripe currency identifiers", () => {
    expect(normalizeCurrency("USD")).toBe("usd");
    expect(() => normalizeCurrency("US dollars")).toThrow("INVALID_CURRENCY");
  });
});
