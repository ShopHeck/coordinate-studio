import "server-only";

import { Prisma } from "@prisma/client";

import { getServerEnv } from "@/lib/config/env";
import {
  getShopifyBillingConnection,
  getShopifyEntitlementCounts,
  getShopifyBillingWorkspace,
  recordShopifyAppSubscriptionSyncFailure,
  synchronizeShopifyAppSubscription,
} from "@/lib/db/shopify-billing-repository";
import {
  resolveShopifyPlanEntitlements,
  resolveShopifyPlanKey,
  entitlementAllows,
  shopifyPlanEntitlements,
  shopifyPricingUrl,
  shopifySubscriptionStatus,
  shopifySubscriptionAccess,
  subscriptionHasUsageMeter,
  type ShopifyPlanHandles,
  type ShopifyEntitlementFeature,
} from "@/lib/domain/billing/shopify-app-pricing";
import {
  shopifyAppPricingProvider,
  ShopifyAppPricingProviderError,
  type ShopifyAppPricingProvider,
} from "@/lib/integrations/billing/shopify-app-pricing";

export class ShopifyBillingApplicationError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_APP_PRICING_NOT_CONFIGURED"
    | "SHOPIFY_PLAN_HANDLE_UNRECOGNIZED"
    | "SHOPIFY_BILLING_SYNC_FAILED"
    | "SHOPIFY_SUBSCRIPTION_REQUIRED"
    | "SHOPIFY_PLAN_LIMIT_REACHED") {
    super(code);
  }
}

export async function assertShopifyEntitlement(input: {
  tenantId: string;
  connectionId: string;
  feature: ShopifyEntitlementFeature;
  alreadyPublished?: boolean;
  provider?: ShopifyAppPricingProvider;
  now?: Date;
}) {
  const env = getServerEnv();
  if (env.SHOPIFY_BILLING_ENFORCEMENT === "off") return;
  if (env.SHOPIFY_BILLING_ENFORCEMENT === "observe") return;
  const workspace = await getShopifyBillingWorkspace(input.tenantId, input.connectionId);
  let billing;
  try {
    // Paid mutations must recheck Shopify, including cancellation and recovery.
    billing = await synchronizeVerifiedShopifySubscription({
      tenantId: input.tenantId,
      shopDomain: workspace.connection.shopDomain,
      provider: input.provider,
      now: input.now,
    });
  } catch {
    throw new ShopifyBillingApplicationError("SHOPIFY_BILLING_SYNC_FAILED");
  }
  const currentCount = input.feature === "catalog:publish"
    ? Math.max(0, billing.limits.publishedProducts - (input.alreadyPublished ? 1 : 0))
    : Number(billing.usage.quantity);
  const permitted = Boolean(
    billing.canUsePaidFeatures
    && billing.entitlements
    && entitlementAllows({
      feature: input.feature,
      entitlements: billing.entitlements,
      currentCount,
      usageBillingActive: input.feature === "production:export"
        ? billing.usage.meterActive
        : false,
    }),
  );
  if (!billing.canUsePaidFeatures) {
    throw new ShopifyBillingApplicationError("SHOPIFY_SUBSCRIPTION_REQUIRED");
  }
  if (!permitted) throw new ShopifyBillingApplicationError("SHOPIFY_PLAN_LIMIT_REACHED");
  return billing.entitlements;
}

function planHandles(): ShopifyPlanHandles {
  const env = getServerEnv();
  return {
    starter: env.SHOPIFY_STARTER_PLAN_HANDLE,
    studio: env.SHOPIFY_STUDIO_PLAN_HANDLE,
    scale: env.SHOPIFY_SCALE_PLAN_HANDLE,
  };
}

function safePlanItems(items: Awaited<ReturnType<ShopifyAppPricingProvider["getActiveSubscription"]>> extends infer T
  ? T extends { items: infer I } ? I : never
  : never) {
  return items.map((item) => ({
    handle: item.handle,
    description: item.description,
    usage: item.usage ? {
      quantity: item.usage.quantity,
      cost: {
        amount: item.usage.cost.amount,
        currencyCode: item.usage.cost.currencyCode,
      },
    } : null,
  })) as Prisma.InputJsonValue;
}

function safePendingUpdate(pendingUpdate: {
  billingPeriod: string;
  items: { handle: string | null }[];
  legacySubscriptionId: string | null;
} | null) {
  if (!pendingUpdate) return null;
  return {
    billingPeriod: pendingUpdate.billingPeriod,
    itemHandles: pendingUpdate.items.flatMap((item) => item.handle ? [item.handle] : []),
    legacySubscriptionId: pendingUpdate.legacySubscriptionId,
  } as Prisma.InputJsonValue;
}

async function recordFailure(input: {
  tenantId: string;
  connectionId: string;
  externalShopId: string;
  code: string;
}) {
  const env = getServerEnv();
  if (!env.SHOPIFY_APP_GID) return;
  await recordShopifyAppSubscriptionSyncFailure({
    ...input,
    externalAppId: env.SHOPIFY_APP_GID,
    errorCode: input.code,
  });
}

export async function synchronizeVerifiedShopifySubscription(input: {
  tenantId: string;
  shopDomain: string;
  provider?: ShopifyAppPricingProvider;
  now?: Date;
}) {
  const env = getServerEnv();
  const provider = input.provider ?? shopifyAppPricingProvider;
  const connection = await getShopifyBillingConnection(input.tenantId, input.shopDomain);
  if (!env.SHOPIFY_APP_GID || !provider.configured()) {
    await recordFailure({
      tenantId: input.tenantId,
      connectionId: connection.id,
      externalShopId: connection.externalShopId!,
      code: "SHOPIFY_APP_PRICING_NOT_CONFIGURED",
    });
    throw new ShopifyBillingApplicationError("SHOPIFY_APP_PRICING_NOT_CONFIGURED");
  }

  let activeSubscription;
  try {
    activeSubscription = await provider.getActiveSubscription({
      appId: env.SHOPIFY_APP_GID,
      shopId: connection.externalShopId!,
    });
  } catch (error) {
    const code = error instanceof ShopifyAppPricingProviderError
      ? error.code
      : "SHOPIFY_BILLING_SYNC_FAILED";
    await recordFailure({
      tenantId: input.tenantId,
      connectionId: connection.id,
      externalShopId: connection.externalShopId!,
      code,
    });
    if (error instanceof ShopifyAppPricingProviderError) throw error;
    throw new ShopifyBillingApplicationError("SHOPIFY_BILLING_SYNC_FAILED");
  }

  if (!activeSubscription) {
    await synchronizeShopifyAppSubscription({
      tenantId: input.tenantId,
      connectionId: connection.id,
      externalAppId: env.SHOPIFY_APP_GID,
      expectedExternalShopId: connection.externalShopId!,
      subscription: null,
      verifiedAt: input.now,
    });
    return getShopifyBillingView(input.tenantId, connection.id, input.now);
  }

  const itemHandles = activeSubscription.items.flatMap((item) => item.handle ? [item.handle] : []);
  const planHandle = resolveShopifyPlanKey(itemHandles, planHandles());
  if (!planHandle) {
    await recordFailure({
      tenantId: input.tenantId,
      connectionId: connection.id,
      externalShopId: connection.externalShopId!,
      code: "SHOPIFY_PLAN_HANDLE_UNRECOGNIZED",
    });
    throw new ShopifyBillingApplicationError("SHOPIFY_PLAN_HANDLE_UNRECOGNIZED");
  }

  await synchronizeShopifyAppSubscription({
    tenantId: input.tenantId,
    connectionId: connection.id,
    externalAppId: env.SHOPIFY_APP_GID,
    expectedExternalShopId: connection.externalShopId!,
    subscription: {
      shopId: activeSubscription.shop.id,
      shopDomain: activeSubscription.shop.myshopifyDomain,
      billingPeriod: activeSubscription.billingPeriod,
      cancelAtEndOfCycle: activeSubscription.cancelAtEndOfCycle,
      trialEndsAt: activeSubscription.trialEndsAt,
      currentBillingCycle: activeSubscription.currentBillingCycle,
      planHandle: planHandles()[planHandle],
      planItems: safePlanItems(activeSubscription.items),
      pendingUpdate: safePendingUpdate(activeSubscription.pendingUpdate),
      legacySubscriptionId: activeSubscription.legacySubscriptionId,
      status: shopifySubscriptionStatus(activeSubscription.trialEndsAt, input.now),
    },
    verifiedAt: input.now,
  });
  return getShopifyBillingView(input.tenantId, connection.id, input.now);
}

export async function getShopifyBillingView(tenantId: string, connectionId: string, now = new Date()) {
  const env = getServerEnv();
  const [workspace, counts] = await Promise.all([
    getShopifyBillingWorkspace(tenantId, connectionId),
    getShopifyEntitlementCounts(tenantId, connectionId),
  ]);
  const subscription = workspace.subscription;
  const planKey = subscription?.planHandle
    ? resolveShopifyPlanKey([subscription.planHandle], planHandles())
    : null;
  const entitlements = subscription?.planHandle
    ? resolveShopifyPlanEntitlements([subscription.planHandle], planHandles())
    : null;
  const usageQuantity = Number(workspace.usage.quantity);
  const includedUsage = entitlements?.includedProductionExports ?? 0;
  const meterActive = subscriptionHasUsageMeter(
    subscription?.planItems,
    env.SHOPIFY_EXPORT_METER_HANDLE,
  );
  const verification = shopifySubscriptionAccess(subscription, now);
  const canUsePaidFeatures = Boolean(verification.allowed && entitlements);

  return {
    configured: Boolean(
      env.SHOPIFY_PARTNER_ORGANIZATION_ID
      && env.SHOPIFY_PARTNER_ACCESS_TOKEN
      && env.SHOPIFY_APP_GID,
    ),
    enforcementMode: env.SHOPIFY_BILLING_ENFORCEMENT,
    canUsePaidFeatures,
    verification,
    pricingUrl: env.SHOPIFY_APP_HANDLE
      ? shopifyPricingUrl(workspace.connection.shopDomain, env.SHOPIFY_APP_HANDLE)
      : null,
    subscription: subscription ? {
      status: subscription.status,
      planKey,
      planLabel: planKey ? shopifyPlanEntitlements[planKey].label : null,
      billingPeriod: subscription.billingPeriod,
      cancelAtEndOfCycle: subscription.cancelAtEndOfCycle,
      trialEndsAt: subscription.trialEndsAt,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      pendingUpdate: subscription.pendingUpdate,
      lastVerifiedAt: subscription.lastVerifiedAt,
      lastSyncAttemptAt: subscription.lastSyncAttemptAt,
      syncErrorCode: subscription.syncErrorCode,
    } : null,
    entitlements,
    limits: {
      publishedProducts: counts.publishedProducts,
      includedProducts: entitlements?.maxPublishedProducts ?? 0,
      productsRemaining: Math.max(0, (entitlements?.maxPublishedProducts ?? 0) - counts.publishedProducts),
    },
    usage: {
      quantity: workspace.usage.quantity,
      eventCount: workspace.usage.eventCount,
      included: includedUsage,
      allowanceRemaining: Math.max(0, includedUsage - usageQuantity),
      meterActive,
      additionalUnitPriceMinor: entitlements?.additionalProductionExportPriceMinor ?? 0,
      currencyCode: entitlements?.currencyCode ?? "USD",
      projectedOverageUnits: Math.max(0, usageQuantity - includedUsage),
      latestEvents: workspace.usage.latestEvents,
    },
  };
}
