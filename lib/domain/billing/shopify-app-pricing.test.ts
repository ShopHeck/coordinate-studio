import { describe, expect, it } from "vitest";

import {
  entitlementAllows,
  resolveShopifyPlanEntitlements,
  resolveShopifyPlanKey,
  shopifyPricingUrl,
  shopifySubscriptionStatus,
  subscriptionHasUsageMeter,
  shopifySubscriptionAccess,
  SHOPIFY_SUBSCRIPTION_FRESHNESS_MS,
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
    expect(entitlementAllows({ feature: "catalog:publish", entitlements: starter!, currentCount: 9 })).toBe(true);
    expect(entitlementAllows({ feature: "catalog:publish", entitlements: starter!, currentCount: 10 })).toBe(false);
  });

  it("keeps the revised commercial terms in integer minor units", () => {
    expect(resolveShopifyPlanEntitlements(["starter"], handles)).toMatchObject({
      monthlyPriceMinor: 1_900,
      maxPublishedProducts: 10,
      includedProductionExports: 50,
      additionalProductionExportPriceMinor: 35,
    });
    expect(resolveShopifyPlanEntitlements(["studio"], handles)).toMatchObject({
      monthlyPriceMinor: 4_900,
      maxPublishedProducts: 50,
      includedProductionExports: 300,
      additionalProductionExportPriceMinor: 25,
    });
    expect(resolveShopifyPlanEntitlements(["scale"], handles)).toMatchObject({
      monthlyPriceMinor: 14_900,
      maxPublishedProducts: 250,
      includedProductionExports: 1_500,
      additionalProductionExportPriceMinor: 15,
    });
  });

  it("caps exports at the included allowance unless Shopify verifies a usage meter", () => {
    const starter = resolveShopifyPlanEntitlements(["starter"], handles)!;
    expect(entitlementAllows({
      feature: "production:export",
      entitlements: starter,
      currentCount: 49,
    })).toBe(true);
    expect(entitlementAllows({
      feature: "production:export",
      entitlements: starter,
      currentCount: 50,
    })).toBe(false);
    expect(entitlementAllows({
      feature: "production:export",
      entitlements: starter,
      currentCount: 50,
      usageBillingActive: true,
    })).toBe(true);
  });

  it("accepts overages only when the verified subscription contains the exact meter", () => {
    expect(subscriptionHasUsageMeter([
      { handle: "studio", usage: null },
      { handle: "production_ready_export", usage: { quantity: "0" } },
    ], "production_ready_export")).toBe(true);
    expect(subscriptionHasUsageMeter([
      { handle: "production_ready_export", usage: null },
    ], "production_ready_export")).toBe(false);
    expect(subscriptionHasUsageMeter([
      { handle: "another_meter", usage: { quantity: "0" } },
    ], "production_ready_export")).toBe(false);
  });

  it("recognizes a current trial without deriving authority from a redirect", () => {
    expect(shopifySubscriptionStatus(new Date("2030-01-02T00:00:00Z"), new Date("2030-01-01T00:00:00Z"))).toBe("TRIALING");
    expect(shopifySubscriptionStatus(null, new Date("2030-01-01T00:00:00Z"))).toBe("ACTIVE");
  });

  it("builds the Shopify-hosted pricing URL from trusted app configuration", () => {
    expect(shopifyPricingUrl("coordinate-studio-review.myshopify.com", "coordinate-studio"))
      .toBe("https://admin.shopify.com/store/coordinate-studio-review/charges/coordinate-studio/pricing_plans");
  });

  it("fails closed for missing, stale, future-dated, or revoked subscription authority", () => {
    const now = new Date("2030-01-15T12:00:00Z");
    const active = {
      status: "ACTIVE", lastVerifiedAt: now, trialEndsAt: null,
      currentPeriodEnd: new Date("2030-02-01T00:00:00Z"), cancelAtEndOfCycle: false,
    };
    expect(shopifySubscriptionAccess(active, now).allowed).toBe(true);
    expect(shopifySubscriptionAccess(null, now).allowed).toBe(false);
    for (const status of ["NO_ACTIVE_PLAN", "SYNC_ERROR", "FROZEN", "CANCELLED", "PAST_DUE"]) {
      expect(shopifySubscriptionAccess({ ...active, status }, now).allowed).toBe(false);
    }
    for (const lastVerifiedAt of [null, new Date(now.getTime() + 1), new Date(now.getTime() - SHOPIFY_SUBSCRIPTION_FRESHNESS_MS)]) {
      expect(shopifySubscriptionAccess({ ...active, lastVerifiedAt }, now)).toMatchObject({
        allowed: false, needsRefresh: true, reason: "VERIFICATION_STALE",
      });
    }
  });

  it("preserves a paid cancellation window but requires verification at the boundary", () => {
    const now = new Date("2030-01-15T12:00:00Z");
    const ending = { status: "ACTIVE", lastVerifiedAt: now, trialEndsAt: null, currentPeriodEnd: new Date(now.getTime() + 1), cancelAtEndOfCycle: true };
    expect(shopifySubscriptionAccess(ending, now).allowed).toBe(true);
    expect(shopifySubscriptionAccess(ending, new Date(now.getTime() + 1))).toMatchObject({ allowed: false, reason: "BILLING_PERIOD_ENDED" });
    expect(shopifySubscriptionAccess({ ...ending, currentPeriodEnd: null }, now).allowed).toBe(false);
    expect(shopifySubscriptionAccess({ ...ending, status: "TRIALING", trialEndsAt: now }, now).allowed).toBe(false);
  });

  it("rejects corrupt allowance counters even when the meter is present", () => {
    for (const currentCount of [-1, NaN, Infinity, 1.5]) {
      expect(entitlementAllows({ feature: "production:export", entitlements: resolveShopifyPlanEntitlements(["studio"], handles)!, currentCount, usageBillingActive: true })).toBe(false);
    }
  });
});
