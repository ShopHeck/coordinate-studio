import { describe, expect, it } from "vitest";

import {
  evaluateShopifyPricingAcceptance,
  ShopifyPricingAcceptanceError,
} from "@/lib/domain/billing/shopify-pricing-acceptance";

const handles = { starter: "starter", studio: "studio", scale: "scale" } as const;
const activeStudio = {
  cancelAtEndOfCycle: false,
  items: [
    { handle: "studio", usage: null },
    { handle: "production_ready_export", usage: { quantity: "2" } },
  ],
  pendingUpdate: null,
};

describe("Shopify App Pricing live acceptance expectations", () => {
  it("accepts a canonical active plan and metered usage", () => {
    expect(evaluateShopifyPricingAcceptance({
      stage: "usage",
      subscription: activeStudio,
      handles,
      expectedPlan: "studio",
      usageMeterHandle: "production_ready_export",
      expectedUsageAtLeast: 1,
    })).toMatchObject({
      subscriptionState: "active",
      planKey: "studio",
      usageQuantity: "2",
    });
  });

  it("requires the expected pending plan for a downgrade", () => {
    expect(evaluateShopifyPricingAcceptance({
      stage: "downgrade",
      subscription: {
        ...activeStudio,
        pendingUpdate: { items: [{ handle: "starter" }] },
      },
      handles,
      expectedPlan: "studio",
      expectedPendingPlan: "starter",
    })).toMatchObject({ planKey: "studio", pendingPlanKey: "starter" });
  });

  it("requires Shopify to report end-of-cycle cancellation", () => {
    expect(() => evaluateShopifyPricingAcceptance({
      stage: "cancel-scheduled",
      subscription: activeStudio,
      handles,
      expectedPlan: "studio",
    })).toThrowError(expect.objectContaining<Partial<ShopifyPricingAcceptanceError>>({
      code: "SHOPIFY_PRICING_ACCEPTANCE_CANCELLATION_NOT_SCHEDULED",
    }));
  });

  it("accepts a declined first charge or completed cancellation only with no active contract", () => {
    expect(evaluateShopifyPricingAcceptance({
      stage: "declined",
      subscription: null,
      handles,
    })).toMatchObject({ subscriptionState: "none", planKey: null });
    expect(() => evaluateShopifyPricingAcceptance({
      stage: "canceled",
      subscription: activeStudio,
      handles,
    })).toThrowError(expect.objectContaining<Partial<ShopifyPricingAcceptanceError>>({
      code: "SHOPIFY_PRICING_ACCEPTANCE_ACTIVE_SUBSCRIPTION_UNEXPECTED",
    }));
  });

  it("fails closed on an unrecognized or mismatched plan", () => {
    expect(() => evaluateShopifyPricingAcceptance({
      stage: "refresh",
      subscription: { ...activeStudio, items: [{ handle: "unknown", usage: null }] },
      handles,
      expectedPlan: "studio",
    })).toThrowError(expect.objectContaining<Partial<ShopifyPricingAcceptanceError>>({
      code: "SHOPIFY_PRICING_ACCEPTANCE_PLAN_UNRECOGNIZED",
    }));
    expect(() => evaluateShopifyPricingAcceptance({
      stage: "upgrade",
      subscription: activeStudio,
      handles,
      expectedPlan: "scale",
    })).toThrowError(expect.objectContaining<Partial<ShopifyPricingAcceptanceError>>({
      code: "SHOPIFY_PRICING_ACCEPTANCE_PLAN_MISMATCH",
    }));
  });

  it("ignores nullable provider handles while still requiring one exact plan handle", () => {
    expect(evaluateShopifyPricingAcceptance({
      stage: "refresh",
      subscription: {
        ...activeStudio,
        items: [{ handle: null, usage: null }, ...activeStudio.items],
      },
      handles,
      expectedPlan: "studio",
    })).toMatchObject({ planKey: "studio" });
  });
});
