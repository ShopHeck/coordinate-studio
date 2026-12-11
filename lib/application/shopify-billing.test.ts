import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  getServerEnv: vi.fn(),
  getShopifyBillingWorkspace: vi.fn(),
  getShopifyEntitlementCounts: vi.fn(),
  getShopifyBillingConnection: vi.fn(),
  recordShopifyAppSubscriptionSyncFailure: vi.fn(),
  synchronizeShopifyAppSubscription: vi.fn(),
  getActiveSubscription: vi.fn(),
}));

vi.mock("@/lib/config/env", () => ({ getServerEnv: mocks.getServerEnv }));
vi.mock("@/lib/db/shopify-billing-repository", () => ({
  getShopifyBillingWorkspace: mocks.getShopifyBillingWorkspace,
  getShopifyEntitlementCounts: mocks.getShopifyEntitlementCounts,
  getShopifyBillingConnection: mocks.getShopifyBillingConnection,
  recordShopifyAppSubscriptionSyncFailure: mocks.recordShopifyAppSubscriptionSyncFailure,
  synchronizeShopifyAppSubscription: mocks.synchronizeShopifyAppSubscription,
}));
vi.mock("@/lib/integrations/billing/shopify-app-pricing", () => ({
  shopifyAppPricingProvider: {
    configured: () => true,
    getActiveSubscription: mocks.getActiveSubscription,
  },
  ShopifyAppPricingProviderError: class ShopifyAppPricingProviderError extends Error {
    code = "SHOPIFY_PARTNER_API_UNAVAILABLE";
  },
}));

function environment(enforcementMode: "off" | "observe" | "enforce" = "observe") {
  return {
    SHOPIFY_BILLING_ENFORCEMENT: enforcementMode,
    SHOPIFY_PARTNER_ORGANIZATION_ID: "organization",
    SHOPIFY_PARTNER_ACCESS_TOKEN: "configured",
    SHOPIFY_APP_GID: "gid://shopify/App/1",
    SHOPIFY_APP_HANDLE: "coordinate-studio",
    SHOPIFY_STARTER_PLAN_HANDLE: "starter",
    SHOPIFY_STUDIO_PLAN_HANDLE: "studio",
    SHOPIFY_SCALE_PLAN_HANDLE: "scale",
    SHOPIFY_EXPORT_METER_HANDLE: "production_ready_export",
  };
}

function workspace() {
  return {
    connection: {
      id: "connection-id",
      shopDomain: "fixture.myshopify.com",
    },
    subscription: {
      status: "ACTIVE",
      planHandle: "studio",
      planItems: [
        { handle: "studio", usage: null },
        { handle: "production_ready_export", usage: { quantity: "12", cost: { amount: "0.00", currencyCode: "USD" } } },
      ],
      billingPeriod: "EVERY_30_DAYS",
      cancelAtEndOfCycle: false,
      trialEndsAt: null,
      currentPeriodStart: new Date("2030-01-01T00:00:00Z"),
      currentPeriodEnd: new Date("2030-02-01T00:00:00Z"),
      pendingUpdate: null,
      lastVerifiedAt: new Date("2030-01-01T00:00:00Z"),
      lastSyncAttemptAt: new Date("2030-01-01T00:00:00Z"),
      syncErrorCode: null,
    },
    usage: {
      quantity: "12",
      eventCount: 12,
      latestEvents: [],
    },
  };
}

describe("Shopify billing application", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2030-01-01T00:01:00Z"));
    mocks.getServerEnv.mockReturnValue(environment());
    const current = workspace();
    mocks.getShopifyBillingWorkspace.mockImplementation(async () => current);
    mocks.getShopifyBillingConnection.mockResolvedValue({ id: "connection-id", externalShopId: "gid://shopify/Shop/2" });
    mocks.getActiveSubscription.mockResolvedValue({
      shop: { id: "gid://shopify/Shop/2", myshopifyDomain: "fixture.myshopify.com" },
      billingPeriod: current.subscription.billingPeriod, cancelAtEndOfCycle: false,
      trialEndsAt: null, currentBillingCycle: { startTime: current.subscription.currentPeriodStart, endTime: current.subscription.currentPeriodEnd },
      items: current.subscription.planItems, pendingUpdate: null, legacySubscriptionId: null,
    });
    mocks.synchronizeShopifyAppSubscription.mockImplementation(async ({ subscription }) => {
      Object.assign(current.subscription, subscription ? {
        ...subscription, lastVerifiedAt: new Date(),
        currentPeriodStart: subscription.currentBillingCycle?.startTime ?? null,
        currentPeriodEnd: subscription.currentBillingCycle?.endTime ?? null,
      } : { status: "NO_ACTIVE_PLAN", planHandle: null });
    });
    mocks.getShopifyEntitlementCounts.mockResolvedValue({ publishedProducts: 23 });
  });
  afterEach(() => vi.useRealTimers());

  it("returns merchant-visible product and export allowance totals from server counts", async () => {
    const { getShopifyBillingView } = await import("@/lib/application/shopify-billing");
    const result = await getShopifyBillingView("tenant-id", "connection-id");

    expect(result.limits).toEqual({
      publishedProducts: 23,
      includedProducts: 50,
      productsRemaining: 27,
    });
    expect(result.usage).toMatchObject({
      quantity: "12",
      included: 300,
      allowanceRemaining: 288,
      meterActive: true,
    });
  });

  it("enforces the published-product ceiling from the verified plan", async () => {
    mocks.getServerEnv.mockReturnValue(environment("enforce"));
    mocks.getShopifyEntitlementCounts.mockResolvedValue({ publishedProducts: 50 });
    const { assertShopifyEntitlement } = await import("@/lib/application/shopify-billing");

    await expect(assertShopifyEntitlement({
      tenantId: "tenant-id",
      connectionId: "connection-id",
      feature: "catalog:publish",
    })).rejects.toMatchObject({ code: "SHOPIFY_PLAN_LIMIT_REACHED" });
  });

  it("revalidates Shopify before allowing a paid mutation", async () => {
    mocks.getServerEnv.mockReturnValue(environment("enforce"));
    const { assertShopifyEntitlement } = await import("@/lib/application/shopify-billing");
    await expect(assertShopifyEntitlement({ tenantId: "tenant-id", connectionId: "connection-id", feature: "production:export" })).resolves.toMatchObject({ key: "studio" });
    expect(mocks.getActiveSubscription).toHaveBeenCalledWith({ appId: "gid://shopify/App/1", shopId: "gid://shopify/Shop/2" });
    expect(mocks.getShopifyBillingWorkspace).toHaveBeenCalledWith("tenant-id", "connection-id");
  });

  it("denies a canceled plan even when the saved plan still says active", async () => {
    mocks.getServerEnv.mockReturnValue(environment("enforce"));
    mocks.getActiveSubscription.mockResolvedValue(null);
    const { assertShopifyEntitlement } = await import("@/lib/application/shopify-billing");
    await expect(assertShopifyEntitlement({ tenantId: "tenant-id", connectionId: "connection-id", feature: "production:export" })).rejects.toMatchObject({ code: "SHOPIFY_SUBSCRIPTION_REQUIRED" });
  });

  it("fails closed during provider failures without using cached authority", async () => {
    mocks.getServerEnv.mockReturnValue(environment("enforce"));
    mocks.getActiveSubscription.mockRejectedValue(new Error("unavailable"));
    const { assertShopifyEntitlement } = await import("@/lib/application/shopify-billing");
    await expect(assertShopifyEntitlement({ tenantId: "tenant-id", connectionId: "connection-id", feature: "production:export" })).rejects.toMatchObject({ code: "SHOPIFY_BILLING_SYNC_FAILED" });
    expect(mocks.recordShopifyAppSubscriptionSyncFailure).toHaveBeenCalled();
  });

  it("allows an idempotent publish at the current product ceiling", async () => {
    mocks.getServerEnv.mockReturnValue(environment("enforce"));
    mocks.getShopifyEntitlementCounts.mockResolvedValue({ publishedProducts: 50 });
    const { assertShopifyEntitlement } = await import("@/lib/application/shopify-billing");
    await expect(assertShopifyEntitlement({ tenantId: "tenant-id", connectionId: "connection-id", feature: "catalog:publish", alreadyPublished: true })).resolves.toMatchObject({ key: "studio" });
  });

  it.each(["off", "observe"] as const)("keeps %s mode non-enforcing and does not contact the provider", async (mode) => {
    mocks.getServerEnv.mockReturnValue(environment(mode));
    const { assertShopifyEntitlement } = await import("@/lib/application/shopify-billing");
    await expect(assertShopifyEntitlement({ tenantId: "tenant-id", connectionId: "connection-id", feature: "production:export" })).resolves.toBeUndefined();
    expect(mocks.getActiveSubscription).not.toHaveBeenCalled();
  });

  it("marks stale plan information as needing refresh without fabricating cancellation", async () => {
    vi.setSystemTime(new Date("2030-01-01T00:20:00Z"));
    const { getShopifyBillingView } = await import("@/lib/application/shopify-billing");
    const result = await getShopifyBillingView("tenant-id", "connection-id");
    expect(result.subscription?.status).toBe("ACTIVE");
    expect(result.canUsePaidFeatures).toBe(false);
    expect(result.verification).toMatchObject({ needsRefresh: true, reason: "VERIFICATION_STALE" });
  });
});
