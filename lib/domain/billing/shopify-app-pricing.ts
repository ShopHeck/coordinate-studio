import { z } from "zod";

export const shopifyPlanKeySchema = z.enum(["starter", "studio", "scale"]);
export type ShopifyPlanKey = z.infer<typeof shopifyPlanKeySchema>;

export type ShopifyPlanHandles = Record<ShopifyPlanKey, string>;

export type ShopifyPlanEntitlements = {
  key: ShopifyPlanKey;
  label: string;
  currencyCode: "USD";
  monthlyPriceMinor: number;
  trialDays: number;
  maxPublishedProducts: number;
  includedProductionExports: number;
  additionalProductionExportPriceMinor: number;
};

/**
 * Launch ceilings are deliberately centralized and server-enforced. They are
 * product policy, not billing-provider data, so changing Shopify prices does
 * not silently change application authorization.
 */
export const shopifyPlanEntitlements: Record<ShopifyPlanKey, ShopifyPlanEntitlements> = {
  starter: {
    key: "starter",
    label: "Starter",
    currencyCode: "USD",
    monthlyPriceMinor: 1_900,
    trialDays: 14,
    maxPublishedProducts: 10,
    includedProductionExports: 50,
    additionalProductionExportPriceMinor: 35,
  },
  studio: {
    key: "studio",
    label: "Studio",
    currencyCode: "USD",
    monthlyPriceMinor: 4_900,
    trialDays: 14,
    maxPublishedProducts: 50,
    includedProductionExports: 300,
    additionalProductionExportPriceMinor: 25,
  },
  scale: {
    key: "scale",
    label: "Scale",
    currencyCode: "USD",
    monthlyPriceMinor: 14_900,
    trialDays: 14,
    maxPublishedProducts: 250,
    includedProductionExports: 1_500,
    additionalProductionExportPriceMinor: 15,
  },
};

export function resolveShopifyPlanKey(
  itemHandles: readonly string[],
  handles: ShopifyPlanHandles,
): ShopifyPlanKey | null {
  const matches = [...new Set((Object.entries(handles) as [ShopifyPlanKey, string][])
    .filter(([, handle]) => itemHandles.includes(handle))
    .map(([key]) => key))];
  return matches.length === 1 ? matches[0] : null;
}

export function resolveShopifyPlanEntitlements(
  itemHandles: readonly string[],
  handles: ShopifyPlanHandles,
) {
  const key = resolveShopifyPlanKey(itemHandles, handles);
  return key ? shopifyPlanEntitlements[key] : null;
}

export function shopifySubscriptionStatus(trialEndsAt: Date | null, now = new Date()) {
  return trialEndsAt && trialEndsAt.getTime() > now.getTime() ? "TRIALING" as const : "ACTIVE" as const;
}

export function shopifyPricingUrl(shopDomain: string, appHandle: string) {
  const storeHandle = shopDomain.replace(/\.myshopify\.com$/i, "");
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(storeHandle)) throw new Error("SHOPIFY_SHOP_DOMAIN_INVALID");
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(appHandle)) throw new Error("SHOPIFY_APP_HANDLE_INVALID");
  return `https://admin.shopify.com/store/${encodeURIComponent(storeHandle)}/charges/${encodeURIComponent(appHandle)}/pricing_plans`;
}

export type ShopifyEntitlementFeature =
  | "catalog:publish"
  | "production:export";

export function entitlementAllows(input: {
  feature: ShopifyEntitlementFeature;
  entitlements: ShopifyPlanEntitlements;
  currentCount?: number;
  usageBillingActive?: boolean;
}) {
  const count = input.currentCount ?? 0;
  if (!Number.isSafeInteger(count) || count < 0) return false;
  switch (input.feature) {
    case "catalog:publish":
      return count < input.entitlements.maxPublishedProducts;
    case "production:export":
      return Boolean(input.usageBillingActive)
        || count < input.entitlements.includedProductionExports;
  }
}

export const SHOPIFY_SUBSCRIPTION_FRESHNESS_MS = 15 * 60_000;

/** Cached subscription labels are not indefinite authority to use paid features. */
export function shopifySubscriptionAccess(subscription: {
  status: string;
  lastVerifiedAt: Date | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtEndOfCycle: boolean;
} | null, now = new Date()) {
  if (!subscription || !["ACTIVE", "TRIALING"].includes(subscription.status)) {
    return { allowed: false, needsRefresh: !subscription || subscription.status === "SYNC_ERROR", reason: "NO_VERIFIED_PLAN" as const };
  }
  const age = now.getTime() - (subscription.lastVerifiedAt?.getTime() ?? NaN);
  if (!Number.isFinite(age) || age < 0 || age >= SHOPIFY_SUBSCRIPTION_FRESHNESS_MS) {
    return { allowed: false, needsRefresh: true, reason: "VERIFICATION_STALE" as const };
  }
  const boundary = subscription.status === "TRIALING"
    ? subscription.trialEndsAt
    : subscription.currentPeriodEnd;
  if ((boundary && boundary.getTime() <= now.getTime())
    || (!boundary && (subscription.status === "TRIALING" || subscription.cancelAtEndOfCycle))) {
    return { allowed: false, needsRefresh: true, reason: "BILLING_PERIOD_ENDED" as const };
  }
  return { allowed: true, needsRefresh: false, reason: "VERIFIED" as const };
}

export function subscriptionHasUsageMeter(planItems: unknown, meterHandle: string) {
  if (!Array.isArray(planItems)) return false;
  return planItems.some((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const candidate = item as Record<string, unknown>;
    return candidate.handle === meterHandle
      && candidate.usage !== null
      && typeof candidate.usage === "object";
  });
}
