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
  const allowed = new Set(["tenant", "shop", "expected-plan"]);
  const parsed = new Map<string, string>();
  for (const argument of process.argv.slice(2)) {
    const match = argument.match(/^--([a-z-]+)=(.+)$/);
    if (!match || !allowed.has(match[1])) {
      throw new Error(
        "USAGE: --tenant=tenant-slug --shop=store.myshopify.com "
        + "[--expected-plan=starter|studio|scale]",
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
  return {
    tenantSlug: tenantSlug.toLowerCase(),
    shopDomain: shopDomain.toLowerCase(),
    expectedPlan: expectedPlan as PlanKey | undefined,
  };
}

const { tenantSlug, shopDomain, expectedPlan } = parseArguments();
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL_REQUIRED");

const {
  getShopifyBillingView,
  synchronizeVerifiedShopifySubscription,
} = await import("@/lib/application/shopify-billing");
const { getServerEnv, requireEnv } = await import("@/lib/config/env");
const {
  resolveShopifyPlanKey,
} = await import("@/lib/domain/billing/shopify-app-pricing");
const {
  shopifyAppPricingProvider,
} = await import("@/lib/integrations/billing/shopify-app-pricing");

const env = getServerEnv();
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
  if (!activeSubscription) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_NO_ACTIVE_SUBSCRIPTION");
  }
  assert.equal(activeSubscription.shop.id, connection.externalShopId);
  assert.equal(activeSubscription.shop.myshopifyDomain, shopDomain);

  const planKey = resolveShopifyPlanKey(
    activeSubscription.items.map((item) => item.handle),
    planHandles,
  );
  if (!planKey) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_PLAN_HANDLE_UNRECOGNIZED");
  }
  if (expectedPlan && planKey !== expectedPlan) {
    throw new Error("SHOPIFY_BILLING_ACCEPTANCE_PLAN_MISMATCH");
  }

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
  assert.equal(accepted.subscription?.planKey, planKey);
  assert.equal(accepted.canUsePaidFeatures, true);
  assert.equal(accepted.enforcementMode, "observe");

  console.log(JSON.stringify({
    result: "accepted",
    environment: env.APP_ENV,
    tenantSlug,
    shopDomain,
    planKey,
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
