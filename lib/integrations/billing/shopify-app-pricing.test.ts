import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Shopify App Pricing Partner API adapter", () => {
  it("returns a strict, normalized active subscription without exposing credentials", async () => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: {
        activeSubscription: {
          shop: {
            id: "gid://shopify/Shop/5678",
            myshopifyDomain: "coordinate-studio-review.myshopify.com",
          },
          billingPeriod: "EVERY_30_DAYS",
          cancelAtEndOfCycle: false,
          trialEndsAt: null,
          currentBillingCycle: {
            startTime: "2026-07-01T00:00:00Z",
            endTime: "2026-08-01T00:00:00Z",
          },
          items: [{
            handle: "studio",
            description: "Studio",
            usage: {
              quantity: "12",
              cost: { amount: "0.00", currencyCode: "USD" },
            },
          }],
          pendingUpdate: null,
          legacySubscriptionId: null,
        },
      },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    const result = await shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    });

    expect(result?.items[0]?.usage?.quantity).toBe("12");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "x-shopify-access-token": "secret-token",
    });
  });

  it("fails closed on GraphQL execution errors", async () => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      errors: [{ message: "Only public apps can access active subscription" }],
    }), { status: 200 })));

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    await expect(shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    })).rejects.toEqual(expect.objectContaining({
      code: "SHOPIFY_PARTNER_API_DENIED",
    }));
  });
});
