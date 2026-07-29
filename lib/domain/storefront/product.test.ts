import { describe, expect, it } from "vitest";

import {
  isFreshShopifyInstallTimestamp,
  moneyToMinorUnits,
  normalizeShopifyShopDomain,
  shopifyNumericId,
  storefrontImportSchema,
} from "@/lib/domain/storefront/product";

describe("Shopify storefront normalization", () => {
  it("normalizes the permanent shop domain without trusting a public custom domain", () => {
    expect(normalizeShopifyShopDomain("  My-Store  ")).toBe("my-store.myshopify.com");
    expect(normalizeShopifyShopDomain("https://My-Store.myshopify.com/admin/settings")).toBe("my-store.myshopify.com");
    expect(normalizeShopifyShopDomain("my-store.myshopify.com/admin")).toBe("my-store.myshopify.com");
    expect(() => normalizeShopifyShopDomain("store.example.com")).toThrow();
  });

  it("accepts only fresh Shopify install timestamps", () => {
    const now = Date.UTC(2026, 6, 18, 12, 0, 0);
    expect(isFreshShopifyInstallTimestamp(Math.floor(now / 1000), now)).toBe(true);
    expect(isFreshShopifyInstallTimestamp(Math.floor((now - 5 * 60_000) / 1000), now)).toBe(true);
    expect(isFreshShopifyInstallTimestamp(Math.floor((now - 5 * 60_000 - 1_000) / 1000), now)).toBe(false);
    expect(isFreshShopifyInstallTimestamp(Math.floor((now + 60_000) / 1000), now)).toBe(true);
    expect(isFreshShopifyInstallTimestamp(Math.floor((now + 61_000) / 1000), now)).toBe(false);
  });

  it("extracts numeric IDs and rejects malformed GIDs", () => {
    expect(shopifyNumericId("gid://shopify/Product/123456789")).toBe("123456789");
    expect(() => shopifyNumericId("gid://shopify/Product/not-a-number")).toThrow("INVALID_SHOPIFY_GID");
  });

  it("converts currency values to integer minor units", () => {
    expect(moneyToMinorUnits("12.34", "USD")).toBe(1234);
    expect(moneyToMinorUnits("1200", "JPY")).toBe(1200);
    expect(moneyToMinorUnits("1.234", "KWD")).toBe(1234);
  });

  it("bounds selected imports and requires a UUID idempotency key", () => {
    const input = {
      connectionId: "00000000-0000-4000-8000-000000000001",
      productIds: ["gid://shopify/Product/123"],
      idempotencyKey: "00000000-0000-4000-8000-000000000002",
    };
    expect(storefrontImportSchema.parse(input)).toEqual(input);
    expect(storefrontImportSchema.safeParse({ ...input, productIds: [] }).success).toBe(false);
  });
});
