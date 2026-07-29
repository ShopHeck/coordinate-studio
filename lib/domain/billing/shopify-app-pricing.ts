import { z } from "zod";

export const shopifyPlanKeySchema = z.enum(["starter", "studio", "scale"]);
export type ShopifyPlanKey = z.infer<typeof shopifyPlanKeySchema>;

export type ShopifyPlanHandles = Record<ShopifyPlanKey, string>;

export type ShopifyPlanEntitlements = {
  key: ShopifyPlanKey;
  label: string;
  maxPublishedProducts: number;
  maxStaffMembers: number;
  maxStoreLocations: number;
  kioskEnabled: boolean;
  includedProductionExports: number;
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
    maxPublishedProducts: 3,
    maxStaffMembers: 1,
    maxStoreLocations: 1,
    kioskEnabled: false,
    includedProductionExports: 50,
  },
  studio: {
    key: "studio",
    label: "Studio",
    maxPublishedProducts: 25,
    maxStaffMembers: 5,
    maxStoreLocations: 3,
    kioskEnabled: true,
    includedProductionExports: 500,
  },
  scale: {
    key: "scale",
    label: "Scale",
    maxPublishedProducts: 100,
    maxStaffMembers: 25,
    maxStoreLocations: 10,
    kioskEnabled: true,
    includedProductionExports: 2_500,
  },
};

export function resolveShopifyPlanKey(
  itemHandles: readonly string[],
  handles: ShopifyPlanHandles,
): ShopifyPlanKey | null {
  const matches = (Object.entries(handles) as [ShopifyPlanKey, string][])
    .filter(([, handle]) => itemHandles.includes(handle))
    .map(([key]) => key);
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
  | "staff:invite"
  | "location:create"
  | "kiosk:use"
  | "production:export";

export function entitlementAllows(input: {
  feature: ShopifyEntitlementFeature;
  entitlements: ShopifyPlanEntitlements;
  currentCount?: number;
}) {
  const count = input.currentCount ?? 0;
  switch (input.feature) {
    case "catalog:publish":
      return count < input.entitlements.maxPublishedProducts;
    case "staff:invite":
      return count < input.entitlements.maxStaffMembers;
    case "location:create":
      return count < input.entitlements.maxStoreLocations;
    case "kiosk:use":
      return input.entitlements.kioskEnabled;
    case "production:export":
      return true;
  }
}
