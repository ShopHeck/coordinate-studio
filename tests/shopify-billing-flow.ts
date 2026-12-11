import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";
import { prismaPgConfig } from "@/lib/db/connection";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

if (!["development", "test", "staging"].includes(process.env.APP_ENV ?? "")) {
  throw new Error("SHOPIFY_BILLING_FLOW_REQUIRES_EXPLICIT_NON_PRODUCTION_ENVIRONMENT");
}

const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL_REQUIRED");

process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
process.env.SHOPIFY_APP_HANDLE = "coordinate-studio";
process.env.SHOPIFY_STARTER_PLAN_HANDLE = "starter";
process.env.SHOPIFY_STUDIO_PLAN_HANDLE = "studio";
process.env.SHOPIFY_SCALE_PLAN_HANDLE = "scale";
process.env.SHOPIFY_BILLING_ENFORCEMENT = "observe";

const {
  getShopifyBillingView,
  assertShopifyEntitlement,
  ShopifyBillingApplicationError,
  synchronizeVerifiedShopifySubscription,
} = await import("@/lib/application/shopify-billing");
const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });

const tenantId = crypto.randomUUID();
const connectionId = crypto.randomUUID();
const numericSuffix = String(Date.now());
const shopDomain = `billing-flow-${numericSuffix}.myshopify.com`;
const externalShopId = `gid://shopify/Shop/${numericSuffix}`;

const activeSubscription = {
  shop: { id: externalShopId, myshopifyDomain: shopDomain },
  billingPeriod: "EVERY_30_DAYS",
  cancelAtEndOfCycle: false,
  trialEndsAt: null,
  currentBillingCycle: {
    startTime: new Date("2026-07-01T00:00:00Z"),
    endTime: new Date("2026-08-01T00:00:00Z"),
  },
  items: [{
    handle: "studio",
    description: "Studio",
    usage: {
      quantity: "0",
      cost: { amount: "0.00", currencyCode: "USD" },
    },
  }],
  pendingUpdate: null,
  legacySubscriptionId: null,
};

try {
  await prisma.tenant.create({
    data: {
      id: tenantId,
      slug: `billing-flow-${numericSuffix}`,
      name: "Shopify billing flow",
      storefrontConnections: {
        create: {
          id: connectionId,
          shopDomain,
          externalShopId,
          displayName: "Billing flow",
          accessTokenCiphertext: "not-a-real-credential",
          scopes: ["read_products"],
          apiVersion: "2026-07",
          syncPolicy: {},
        },
      },
    },
  });

  const provider = {
    configured: () => true,
    getActiveSubscription: async () => activeSubscription,
  };
  const active = await synchronizeVerifiedShopifySubscription({
    tenantId,
    shopDomain,
    provider,
    now: new Date("2026-07-15T00:00:00Z"),
  });
  assert.equal(active.subscription?.status, "ACTIVE");
  assert.equal(active.subscription?.planKey, "studio");
  assert.equal(active.entitlements?.monthlyPriceMinor, 9_900);
  assert.equal(active.entitlements?.includedProductionExports, 300);
  assert.equal(active.entitlements?.additionalProductionExportPriceMinor, 25);
  assert.equal(active.usage.meterActive, false);
  assert.equal(active.canUsePaidFeatures, true);

  process.env.SHOPIFY_BILLING_ENFORCEMENT = "enforce";
  await assertShopifyEntitlement({ tenantId, connectionId, feature: "production:export", provider, now: new Date("2026-07-15T00:01:00Z") });
  const scheduledProvider = { configured: () => true, getActiveSubscription: async () => ({ ...activeSubscription, cancelAtEndOfCycle: true }) };
  await assertShopifyEntitlement({ tenantId, connectionId, feature: "catalog:publish", provider: scheduledProvider, now: new Date("2026-07-31T23:59:59Z") });
  await assert.rejects(
    assertShopifyEntitlement({ tenantId, connectionId, feature: "production:export", provider: scheduledProvider, now: new Date("2026-08-01T00:00:00Z") }),
    (error) => error instanceof ShopifyBillingApplicationError && error.code === "SHOPIFY_SUBSCRIPTION_REQUIRED",
  );
  await assert.rejects(
    assertShopifyEntitlement({ tenantId, connectionId, feature: "production:export", provider: { configured: () => true, getActiveSubscription: async () => { throw new Error("fixture-outage"); } } }),
    (error) => error instanceof ShopifyBillingApplicationError && error.code === "SHOPIFY_BILLING_SYNC_FAILED",
  );

  const noPlan = await synchronizeVerifiedShopifySubscription({
    tenantId,
    shopDomain,
    provider: {
      configured: () => true,
      getActiveSubscription: async () => null,
    },
    now: new Date("2026-07-16T00:00:00Z"),
  });
  assert.equal(noPlan.subscription?.status, "NO_ACTIVE_PLAN");
  assert.equal(noPlan.canUsePaidFeatures, false);
  await assert.rejects(
    assertShopifyEntitlement({ tenantId, connectionId, feature: "production:export", provider: { configured: () => true, getActiveSubscription: async () => null } }),
    (error) => error instanceof ShopifyBillingApplicationError && error.code === "SHOPIFY_SUBSCRIPTION_REQUIRED",
  );
  await assertShopifyEntitlement({ tenantId, connectionId, feature: "production:export", provider, now: new Date("2026-07-16T12:00:00Z") });

  await assert.rejects(
    synchronizeVerifiedShopifySubscription({
      tenantId,
      shopDomain,
      provider: {
        configured: () => true,
        getActiveSubscription: async () => ({
          ...activeSubscription,
          items: [{ ...activeSubscription.items[0], handle: "unmapped-plan" }],
        }),
      },
      now: new Date("2026-07-17T00:00:00Z"),
    }),
    (error) => error instanceof ShopifyBillingApplicationError
      && error.code === "SHOPIFY_PLAN_HANDLE_UNRECOGNIZED",
  );
  const failed = await getShopifyBillingView(tenantId, connectionId);
  assert.equal(failed.subscription?.status, "SYNC_ERROR");
  assert.equal(failed.canUsePaidFeatures, false);
  console.log("Staging database replay passed: active plan, scheduled cancellation, cycle boundary denial, provider outage denial, canceled plan, recovery, and fail-closed mapping. Provider responses are controlled fixtures; no Shopify charges or plans were changed.");
} finally {
  await prisma.auditLog.deleteMany({ where: { tenantId } });
  await prisma.storefrontConnection.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.$disconnect();
}
