import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  complete: vi.fn(),
  fail: vi.fn(),
  lease: vi.fn(),
  listSync: vi.fn(),
  synchronize: vi.fn(),
}));

vi.mock("@/lib/db/shopify-billing-repository", () => ({
  completeShopifyUsageEvent: mocks.complete,
  failShopifyUsageEvent: mocks.fail,
  leaseNextShopifyUsageEvent: mocks.lease,
  listShopifySubscriptionsDueForSync: mocks.listSync,
}));

vi.mock("@/lib/application/shopify-billing", () => ({
  synchronizeVerifiedShopifySubscription: mocks.synchronize,
}));

vi.mock("@/lib/integrations/billing/shopify-app-events", async () => {
  const actual = await vi.importActual<typeof import("@/lib/integrations/billing/shopify-app-events")>(
    "@/lib/integrations/billing/shopify-app-events",
  );
  return {
    ...actual,
    shopifyAppEventsProvider: { configured: () => false, deliverBillingEvent: vi.fn() },
  };
});

vi.mock("@/lib/integrations/billing/shopify-app-pricing", () => ({
  shopifyAppPricingProvider: { configured: () => false, getActiveSubscription: vi.fn() },
}));

const event = {
  id: "5ad57f8f-12e2-4e19-906f-1bf4caa4e2ab",
  tenantId: "cccf6bbc-4b03-48d9-8bee-3d993f2bc962",
  storefrontConnectionId: "37cc30ef-feb6-4e63-ae8e-8e104e99a0ab",
  productionFileId: "855402f4-7af1-45cf-812a-87d9f2727e9c",
  meterHandle: "production_ready_export",
  quantity: { toString: () => "1" },
  status: "RETRY_WAIT",
  idempotencyKey: "shopify-production-export:fixture",
  providerEventId: null,
  occurredAt: new Date("2026-07-31T12:00:00Z"),
  availableAt: new Date("2026-07-31T12:01:00Z"),
  attemptCount: 1,
  maxAttempts: 8,
  lastAttemptAt: new Date("2026-07-31T12:00:00Z"),
  deliveredAt: null,
  lastErrorCode: null,
  createdAt: new Date("2026-07-31T12:00:00Z"),
  updatedAt: new Date("2026-07-31T12:00:00Z"),
  externalShopId: "gid://shopify/Shop/12345",
} as never;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.lease.mockResolvedValueOnce(event).mockResolvedValueOnce(null);
  mocks.complete.mockResolvedValue(undefined);
  mocks.fail.mockResolvedValue({ deadLetter: true });
  mocks.listSync.mockResolvedValue([{ id: "connection", tenantId: "tenant", shopDomain: "fixture.myshopify.com" }]);
  mocks.synchronize.mockResolvedValue(undefined);
});

describe("Shopify billing worker", () => {
  it("delivers committed usage and reconciles a due subscription", async () => {
    const appEventsProvider = {
      configured: () => true,
      deliverBillingEvent: vi.fn().mockResolvedValue({
        acceptedReference: "app-events:cs_fixture",
        idempotentReplay: false,
      }),
    };
    const appPricingProvider = {
      configured: () => true,
      getActiveSubscription: vi.fn(),
    };
    const { runShopifyBillingWorkerBatch } = await import("@/lib/application/shopify-billing-worker");
    const result = await runShopifyBillingWorkerBatch({ appEventsProvider, appPricingProvider });

    expect(result).toMatchObject({
      usageDelivered: 1,
      usageFailed: 0,
      subscriptionsSynchronized: 1,
      subscriptionSyncFailed: 0,
    });
    expect(appEventsProvider.deliverBillingEvent).toHaveBeenCalledWith(expect.objectContaining({
      shopId: "gid://shopify/Shop/12345",
      quantity: "1",
    }));
    expect(mocks.complete).toHaveBeenCalledWith(expect.objectContaining({
      acceptedReference: "app-events:cs_fixture",
    }));
  });

  it("dead-letters through the repository without exposing provider details", async () => {
    const appEventsProvider = {
      configured: () => true,
      deliverBillingEvent: vi.fn().mockRejectedValue(new Error("SHOPIFY_APP_EVENTS_DENIED")),
    };
    const appPricingProvider = { configured: () => false, getActiveSubscription: vi.fn() };
    const { runShopifyBillingWorkerBatch } = await import("@/lib/application/shopify-billing-worker");
    const result = await runShopifyBillingWorkerBatch({ appEventsProvider, appPricingProvider });
    expect(result).toMatchObject({ usageFailed: 1, usageDeadLettered: 1 });
    expect(mocks.fail).toHaveBeenCalledWith(expect.objectContaining({
      errorCode: "SHOPIFY_APP_EVENTS_DENIED",
    }));
  });
});
