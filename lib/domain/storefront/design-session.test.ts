import { describe, expect, it } from "vitest";

import {
  approveStorefrontDesignSchema,
  shopifyNumericIdFromGid,
  shopifyProductGid,
  shopifyVariantGid,
} from "@/lib/domain/storefront/design-session";

describe("storefront design session contract", () => {
  it("normalizes Shopify numeric resource IDs without accepting arbitrary GIDs", () => {
    expect(shopifyProductGid("123")).toBe("gid://shopify/Product/123");
    expect(shopifyVariantGid("456")).toBe("gid://shopify/ProductVariant/456");
    expect(shopifyNumericIdFromGid("gid://shopify/ProductVariant/456", "ProductVariant")).toBe("456");
    expect(() => shopifyProductGid("gid://shopify/Product/123")).toThrow();
  });

  it("requires all explicit shopper confirmations", () => {
    const result = approveStorefrontDesignSchema.safeParse({
      sessionId: crypto.randomUUID(),
      sessionToken: "a".repeat(64),
      location: {
        latitude: 40.6892,
        longitude: -74.0445,
        coordinateFormat: "cardinal",
      },
      personalization: {
        templateId: crypto.randomUUID(),
        primaryText: "M + A",
        secondaryText: "",
        dateText: "",
        message: "",
        fontFamily: "serif",
        alignment: "center",
        fontScale: 1,
        letterSpacingMm: 0.04,
      },
      confirmation: { spelling: true, location: true, production: false },
    });
    expect(result.success).toBe(false);
  });
});
