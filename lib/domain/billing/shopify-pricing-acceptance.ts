import {
  resolveShopifyPlanKey,
  type ShopifyPlanHandles,
  type ShopifyPlanKey,
} from "@/lib/domain/billing/shopify-app-pricing";

export const shopifyPricingAcceptanceStages = [
  "first",
  "refresh",
  "declined",
  "upgrade",
  "downgrade",
  "cancel-scheduled",
  "canceled",
  "reinstall",
  "recovery",
  "usage",
] as const;

export type ShopifyPricingAcceptanceStage = typeof shopifyPricingAcceptanceStages[number];

export type ShopifyPricingAcceptanceSubscription = {
  cancelAtEndOfCycle: boolean;
  items: {
    handle: string | null;
    usage: { quantity: string } | null;
  }[];
  pendingUpdate: {
    items: { handle: string | null }[];
  } | null;
};

export class ShopifyPricingAcceptanceError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_PRICING_ACCEPTANCE_EXPECTATION_INVALID"
    | "SHOPIFY_PRICING_ACCEPTANCE_ACTIVE_SUBSCRIPTION_UNEXPECTED"
    | "SHOPIFY_PRICING_ACCEPTANCE_ACTIVE_SUBSCRIPTION_REQUIRED"
    | "SHOPIFY_PRICING_ACCEPTANCE_PLAN_UNRECOGNIZED"
    | "SHOPIFY_PRICING_ACCEPTANCE_PLAN_MISMATCH"
    | "SHOPIFY_PRICING_ACCEPTANCE_PENDING_PLAN_REQUIRED"
    | "SHOPIFY_PRICING_ACCEPTANCE_PENDING_PLAN_UNRECOGNIZED"
    | "SHOPIFY_PRICING_ACCEPTANCE_PENDING_PLAN_MISMATCH"
    | "SHOPIFY_PRICING_ACCEPTANCE_CANCELLATION_NOT_SCHEDULED"
    | "SHOPIFY_PRICING_ACCEPTANCE_USAGE_METER_REQUIRED"
    | "SHOPIFY_PRICING_ACCEPTANCE_USAGE_BELOW_EXPECTATION") {
    super(code);
  }
}

export function isShopifyPricingAcceptanceStage(value: string): value is ShopifyPricingAcceptanceStage {
  return shopifyPricingAcceptanceStages.includes(value as ShopifyPricingAcceptanceStage);
}

export function evaluateShopifyPricingAcceptance(input: {
  stage: ShopifyPricingAcceptanceStage;
  subscription: ShopifyPricingAcceptanceSubscription | null;
  handles: ShopifyPlanHandles;
  expectedPlan?: ShopifyPlanKey;
  expectedPendingPlan?: ShopifyPlanKey;
  usageMeterHandle?: string;
  expectedUsageAtLeast?: number;
}) {
  const expectsNoActiveSubscription = input.stage === "declined" || input.stage === "canceled";
  if (expectsNoActiveSubscription) {
    if (input.expectedPlan || input.expectedPendingPlan || input.expectedUsageAtLeast !== undefined) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_EXPECTATION_INVALID");
    }
    if (input.subscription) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_ACTIVE_SUBSCRIPTION_UNEXPECTED");
    }
    return {
      stage: input.stage,
      subscriptionState: "none" as const,
      planKey: null,
      pendingPlanKey: null,
      cancelAtEndOfCycle: false,
      usageQuantity: null,
    };
  }

  if (!input.expectedPlan) {
    throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_EXPECTATION_INVALID");
  }
  if (!input.subscription) {
    throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_ACTIVE_SUBSCRIPTION_REQUIRED");
  }

  const planKey = resolveShopifyPlanKey(
    input.subscription.items.flatMap((item) => item.handle ? [item.handle] : []),
    input.handles,
  );
  if (!planKey) {
    throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_PLAN_UNRECOGNIZED");
  }
  if (planKey !== input.expectedPlan) {
    throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_PLAN_MISMATCH");
  }

  let pendingPlanKey: ShopifyPlanKey | null = null;
  if (input.stage === "downgrade") {
    if (!input.expectedPendingPlan || !input.subscription.pendingUpdate) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_PENDING_PLAN_REQUIRED");
    }
    pendingPlanKey = resolveShopifyPlanKey(
      input.subscription.pendingUpdate.items.flatMap((item) => item.handle ? [item.handle] : []),
      input.handles,
    );
    if (!pendingPlanKey) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_PENDING_PLAN_UNRECOGNIZED");
    }
    if (pendingPlanKey !== input.expectedPendingPlan) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_PENDING_PLAN_MISMATCH");
    }
  } else if (input.expectedPendingPlan) {
    throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_EXPECTATION_INVALID");
  }

  if (input.stage === "cancel-scheduled" && !input.subscription.cancelAtEndOfCycle) {
    throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_CANCELLATION_NOT_SCHEDULED");
  }

  let usageQuantity: string | null = null;
  if (input.stage === "usage") {
    if (!input.usageMeterHandle || input.expectedUsageAtLeast === undefined) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_EXPECTATION_INVALID");
    }
    const meter = input.subscription.items.find((item) => item.handle === input.usageMeterHandle);
    if (!meter?.usage) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_USAGE_METER_REQUIRED");
    }
    const quantity = Number(meter.usage.quantity);
    if (!Number.isFinite(quantity) || quantity < input.expectedUsageAtLeast) {
      throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_USAGE_BELOW_EXPECTATION");
    }
    usageQuantity = meter.usage.quantity;
  } else if (input.expectedUsageAtLeast !== undefined) {
    throw new ShopifyPricingAcceptanceError("SHOPIFY_PRICING_ACCEPTANCE_EXPECTATION_INVALID");
  }

  return {
    stage: input.stage,
    subscriptionState: "active" as const,
    planKey,
    pendingPlanKey,
    cancelAtEndOfCycle: input.subscription.cancelAtEndOfCycle,
    usageQuantity,
  };
}
