import { describe, expect, it } from "vitest";

import {
  normalizeShopifyScopes,
  REQUIRED_SHOPIFY_SCOPES,
} from "@/lib/domain/storefront/shopify-scopes";

describe("normalizeShopifyScopes", () => {
  it("retains every mandatory storefront scope when configuration is stale", () => {
    expect(normalizeShopifyScopes("read_products")).toEqual([...REQUIRED_SHOPIFY_SCOPES]);
  });

  it("deduplicates optional valid scopes without trusting malformed values", () => {
    expect(normalizeShopifyScopes("read_products, read_inventory,read_inventory,INVALID SCOPE")).toEqual([
      ...REQUIRED_SHOPIFY_SCOPES,
      "read_inventory",
    ]);
  });
});
