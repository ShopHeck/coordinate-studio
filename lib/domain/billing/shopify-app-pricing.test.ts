import { describe, expect, it } from "vitest";

import {
  entitlementAllows,
  resolveShopifyPlanEntitlements,
  resolveShopifyPlanKey,
  shopifyPricingUrl,
  shopifySubscriptionStatus,
} from "@/lib/domain/billing/shopify-app-pricing";

const handles = { starter: "starter", studio: "studio", scale: "scale" };

describe("Shopify App Pricing domain", () => {
  it("maps exactly one verified plan handle and rejects unknown or ambiguous plans", () => {
    expect(resolveShopifyPlanKey(["studio", "production_ready_export"], handles)).toBe("studio");
    expect(resolveShopifyPlanKey(["unknown"], handles)).toBeNull();
    expect(resolveShopifyPlanKey(["starter", "scale"], handles)).toBeNull();
  });

  it("keeps feature ceilings in server-owned policy", () => {
    const starter = resolveShopifyPlanEntitlements(["starter"], handles);
    expect(starter).not.toBeNull();
    expect(entitlementAllows({ feature: "catalog:publish", entitlements: starter!, currentCount: 2 })).toBe(true);
    expect(entitlementAllows({ feature: "catalog:publish", entitlements: starter!, currentCount: 3 })).toBe(false);
    expect(entitlementAllows({ feature: "kiosk:use", entitlements: starter! })).toBe(false);
  });

  it("recognizes a current trial without deriving authority from a redirect", () => {
    expect(shopifySubscriptionStatus(new Date("2030-01-02T00:00:00Z"), new Date("2030-01-01T00:00:00Z"))).toBe("TRIALING");
    expect(shopifySubscriptionStatus(null, new Date("2030-01-01T00:00:00Z"))).toBe("ACTIVE");
  });

  it("builds the Shopify-hosted pricing URL from trusted app configuration", () => {
    expect(shopifyPricingUrl("coordinate-studio-review.myshopify.com", "coordinate-studio"))
      .toBe("https://admin.shopify.com/store/coordinate-studio-review/charges/coordinate-studio/pricing_plans");
  });
});
