import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  StorefrontConnectionStatus,
  StorefrontProvider,
} from "@prisma/client";
import { config } from "dotenv";

import { prismaPgConfig } from "@/lib/db/connection";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

type PlanKey = "starter" | "studio" | "scale";

function parseArguments() {
  const allowed = new Set([
    "tenant",
    "shop",
    "stage",
    "expected-plan",
    "expected-pending-plan",
    "expected-usage-at-least",
  ]);
  const parsed = new Map<string, string>();
  for (const argument of process.argv.slice(2)) {
    const match = argument.match(/^--([a-z-]+)=(.+)$/);
    if (!match || !allowed.has(match[1])) {
      throw new Error(
        "USAGE: --tenant=tenant-slug --shop=store.myshopify.com "
        + "--stage=first|refresh|declined|upgrade|downgrade|cancel-scheduled|canceled|reinstall|recovery|usage "
        + "[--expected-plan=starter|studio|scale] "
        + "[--expected-pending-plan=starter|studio|scale] [--expected-usage-at-least=1]",
      );
    }
    parsed.set(match[1], match[2]);
  }
  const shopDomain = parsed.get("shop");
  if (!shopDomain || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(shopDomain)) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_SHOP_INVALID");
  }
  const tenantSlug = parsed.get("tenant");
  if (!tenantSlug || !/^[a-z0-9][a-z0-9-]{0,79}$/i.test(tenantSlug)) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_TENANT_INVALID");
  }
  const expectedPlan = parsed.get("expected-plan");
  if (
    expectedPlan
    && expectedPlan !== "starter"
    && expectedPlan !== "studio"
    && expectedPlan !== "scale"
  ) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_PLAN_INVALID");
  }
  const expectedPendingPlan = parsed.get("expected-pending-plan");
  if (
    expectedPendingPlan
    && expectedPendingPlan !== "starter"
    && expectedPendingPlan !== "studio"
    && expectedPendingPlan !== "scale"
  ) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_PENDING_PLAN_INVALID");
  }
  const stage = parsed.get("stage") ?? "refresh";
  const expectedUsageAtLeastRaw = parsed.get("expected-usage-at-least");
  const expectedUsageAtLeast = expectedUsageAtLeastRaw === undefined
    ? undefined
    : Number(expectedUsageAtLeastRaw);
  if (
    expectedUsageAtLeast !== undefined
    && (!Number.isInteger(expectedUsageAtLeast) || expectedUsageAtLeast < 1)
  ) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_USAGE_INVALID");
  }
  return {
    tenantSlug: tenantSlug.toLowerCase(),
    shopDomain: shopDomain.toLowerCase(),
    stage,
    expectedPlan: expectedPlan as PlanKey | undefined,
    expectedPendingPlan: expectedPendingPlan as PlanKey | undefined,
    expectedUsageAtLeast,
  };
}

const {
  tenantSlug,
  shopDomain,
  stage: stageArgument,
  expectedPlan,
  expectedPendingPlan,
  expectedUsageAtLeast,
} = parseArguments();
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL_REQUIRED");

const {
  getShopifyBillingView,
  synchronizeVerifiedShopifySubscription,
} = await import("@/lib/application/shopify-billing");
const { getServerEnv, requireEnv } = await import("@/lib/config/env");
const {
  evaluateShopifyPricingAcceptance,
  isShopifyPricingAcceptanceStage,
} = await import("@/lib/domain/billing/shopify-pricing-acceptance");
const {
  shopifyAppPricingProvider,
} = await import("@/lib/integrations/billing/shopify-app-pricing");

const env = getServerEnv();
if (!isShopifyPricingAcceptanceStage(stageArgument)) {
  throw new Error("SHOPIFY_BILLING_ACCEPTANCE_STAGE_INVALID");
}
if (env.APP_ENV === "production") {
  throw new Error("SHOPIFY_BILLING_ACCEPTANCE_REFUSES_PRODUCTION");
}
if (env.SHOPIFY_BILLING_ENFORCEMENT !== "observe") {
  throw new Error("SHOPIFY_BILLING_ACCEPTANCE_REQUIRES_OBSERVE_MODE");
}

const appId = requireEnv("SHOPIFY_APP_GID");
requireEnv("SHOPIFY_PARTNER_ORGANIZATION_ID");
requireEnv("SHOPIFY_PARTNER_ACCESS_TOKEN");
requireEnv("SHOPIFY_APP_HANDLE");

const planHandles = {
  starter: env.SHOPIFY_STARTER_PLAN_HANDLE,
  studio: env.SHOPIFY_STUDIO_PLAN_HANDLE,
  scale: env.SHOPIFY_SCALE_PLAN_HANDLE,
};
const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });

try {
  const tenant = await prisma.tenant.findUnique({
    where: { slug: tenantSlug },
    select: { id: true },
  });
  if (!tenant) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_TENANT_NOT_FOUND");
  }
  const connection = await prisma.storefrontConnection.findFirst({
    where: {
      tenantId: tenant.id,
      provider: StorefrontProvider.SHOPIFY,
      shopDomain,
      status: StorefrontConnectionStatus.ACTIVE,
      disconnectedAt: null,
    },
    select: {
      id: true,
      tenantId: true,
      externalShopId: true,
    },
  });
  if (!connection?.externalShopId) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_CONNECTION_NOT_FOUND");
  }

  const activeSubscription = await shopifyAppPricingProvider.getActiveSubscription({
    appId,
    shopId: connection.externalShopId,
  });
  if (activeSubscription) {
    assert.equal(activeSubscription.shop.id, connection.externalShopId);
    assert.equal(activeSubscription.shop.myshopifyDomain, shopDomain);
  }
  const expectation = evaluateShopifyPricingAcceptance({
    stage: stageArgument,
    subscription: activeSubscription,
    handles: planHandles,
    expectedPlan,
    expectedPendingPlan,
    usageMeterHandle: env.SHOPIFY_EXPORT_METER_HANDLE,
    expectedUsageAtLeast,
  });

  await synchronizeVerifiedShopifySubscription({
    tenantId: connection.tenantId,
    shopDomain,
    provider: {
      configured: () => true,
      getActiveSubscription: async ({ appId: requestedAppId, shopId }) => {
        assert.equal(requestedAppId, appId);
        assert.equal(shopId, connection.externalShopId);
        return activeSubscription;
      },
    },
  });
  const accepted = await getShopifyBillingView(connection.tenantId, connection.id);
  if (expectation.subscriptionState === "active") {
    assert.equal(accepted.subscription?.planKey, expectation.planKey);
    assert.equal(accepted.canUsePaidFeatures, true);
  } else {
    assert.equal(accepted.subscription?.status, "NO_ACTIVE_PLAN");
    assert.equal(accepted.canUsePaidFeatures, false);
  }
  assert.equal(accepted.enforcementMode, "observe");

  console.log(JSON.stringify({
    result: "accepted",
    environment: env.APP_ENV,
    tenantSlug,
    shopDomain,
    stage: expectation.stage,
    subscriptionState: expectation.subscriptionState,
    planKey: expectation.planKey,
    pendingPlanKey: expectation.pendingPlanKey,
    usageQuantity: expectation.usageQuantity,
    subscriptionStatus: accepted.subscription?.status,
    billingPeriod: accepted.subscription?.billingPeriod,
    cancelAtEndOfCycle: accepted.subscription?.cancelAtEndOfCycle,
    currentPeriodStart: accepted.subscription?.currentPeriodStart,
    currentPeriodEnd: accepted.subscription?.currentPeriodEnd,
    pricingUrl: accepted.pricingUrl,
    enforcementMode: accepted.enforcementMode,
  }, null, 2));
} finally {
  await prisma.$disconnect();
}
