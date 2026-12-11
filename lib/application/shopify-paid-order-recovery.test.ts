import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  finishShopifyWebhook: vi.fn(),
  getActiveShopifyAccessToken: vi.fn(),
  getLatestRecoverableShopifyPaidWebhook: vi.fn(),
  getShopifyConnectionByDomain: vi.fn(),
  getShopifyPaidOrder: vi.fn(),
  processShopifyPaidOrder: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/application/storefront", () => ({
  getActiveShopifyAccessToken: mocks.getActiveShopifyAccessToken,
}));
vi.mock("@/lib/db/shopify-order-repository", () => ({
  getLatestRecoverableShopifyPaidWebhook: mocks.getLatestRecoverableShopifyPaidWebhook,
  processShopifyPaidOrder: mocks.processShopifyPaidOrder,
}));
vi.mock("@/lib/db/storefront-repository", () => ({
  finishShopifyWebhook: mocks.finishShopifyWebhook,
  getShopifyConnectionByDomain: mocks.getShopifyConnectionByDomain,
}));
vi.mock("@/lib/integrations/storefronts/shopify", () => ({
  getShopifyPaidOrder: mocks.getShopifyPaidOrder,
}));

import {
  recoverLatestFailedShopifyPaidOrder,
  ShopifyPaidOrderRecoveryError,
} from "@/lib/application/shopify-paid-order-recovery";

describe("recoverLatestFailedShopifyPaidOrder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getShopifyConnectionByDomain.mockResolvedValue({
      id: "connection-1",
      tenantId: "tenant-1",
    });
  });

  it("fails closed before reading a webhook when the trusted actor tenant differs", async () => {
    await expect(recoverLatestFailedShopifyPaidOrder(
      "coordinate-studio-review.myshopify.com",
      "tenant-2",
    )).rejects.toMatchObject({
      code: "SHOPIFY_PAID_ORDER_RECOVERY_TENANT_MISMATCH",
    } satisfies Partial<ShopifyPaidOrderRecoveryError>);
    expect(mocks.getLatestRecoverableShopifyPaidWebhook).not.toHaveBeenCalled();
    expect(mocks.getActiveShopifyAccessToken).not.toHaveBeenCalled();
  });

  it("replays one Shopify-authoritative failed event and marks it finished", async () => {
    const createdAt = new Date("2026-08-12T12:00:00.000Z");
    mocks.getLatestRecoverableShopifyPaidWebhook.mockResolvedValue({
      id: "event-1",
      externalOrderId: "gid://shopify/Order/1",
      createdAt,
    });
    mocks.getActiveShopifyAccessToken.mockResolvedValue({ accessToken: "encrypted-provider-token" });
    mocks.getShopifyPaidOrder.mockResolvedValue({ id: "gid://shopify/Order/1" });
    mocks.processShopifyPaidOrder.mockResolvedValue({
      disposition: "created",
      createdJobCount: 1,
      openIssueCount: 0,
    });

    await expect(recoverLatestFailedShopifyPaidOrder(
      "coordinate-studio-review.myshopify.com",
      "tenant-1",
    )).resolves.toEqual({
      disposition: "created",
      createdJobCount: 1,
      openIssueCount: 0,
      recoveredEventCreatedAt: createdAt.toISOString(),
    });
    expect(mocks.processShopifyPaidOrder).toHaveBeenCalledWith(expect.objectContaining({
      webhookEventId: "event-1",
      connection: expect.objectContaining({ tenantId: "tenant-1" }),
    }));
    expect(mocks.finishShopifyWebhook).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      webhookId: "event-1",
      connectionId: "connection-1",
    });
  });
});
