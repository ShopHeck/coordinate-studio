import { describe, expect, it } from "vitest";

import {
  shopifyAppEventIdempotencyKey,
  shopifyAppEventQuantitySchema,
  shopifyUsageRetryDelaySeconds,
} from "@/lib/domain/billing/shopify-app-events";

describe("Shopify App Events contract", () => {
  it("creates a stable provider key within Shopify's 64-character limit", () => {
    const internal = "shopify-production-export:7bada5b1-8e1c-4f22-a833-f628be1f97b0:production_ready_export";
    const first = shopifyAppEventIdempotencyKey(internal);
    expect(first).toBe(shopifyAppEventIdempotencyKey(internal));
    expect(first).toHaveLength(46);
    expect(first).toMatch(/^cs_[A-Za-z0-9_-]+$/);
    expect(shopifyAppEventIdempotencyKey(`${internal}:other`)).not.toBe(first);
  });

  it("accepts non-zero whole or fixed-precision quantities only", () => {
    expect(shopifyAppEventQuantitySchema.parse("1")).toBe("1");
    expect(shopifyAppEventQuantitySchema.parse("1.500000")).toBe("1.500000");
    expect(shopifyAppEventQuantitySchema.safeParse("0").success).toBe(false);
    expect(shopifyAppEventQuantitySchema.safeParse("1.0000001").success).toBe(false);
  });

  it("uses bounded exponential retry delays", () => {
    expect(shopifyUsageRetryDelaySeconds(1)).toBe(15);
    expect(shopifyUsageRetryDelaySeconds(3)).toBe(60);
    expect(shopifyUsageRetryDelaySeconds(20)).toBe(900);
  });
});
