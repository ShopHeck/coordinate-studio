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

  it("accepts Shopify metadata and a meter-aware subscription without weakening plan validation", async () => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: {
        activeSubscription: {
          shop: {
            id: "gid://shopify/Shop/5678",
            myshopifyDomain: "coordinate-studio-review.myshopify.com",
          },
          billingPeriod: "EVERY_30_DAYS",
          cancelAtEndOfCycle: false,
          trialEndsAt: "2026-08-19T12:00:00Z",
          currentBillingCycle: null,
          items: [
            { handle: "studio", description: "Studio", usage: null },
            {
              handle: "production_ready_export",
              description: null,
              usage: {
                quantity: 0,
                cost: { amount: 0, currencyCode: "USD" },
              },
            },
          ],
          pendingUpdate: null,
          legacySubscriptionId: null,
        },
      },
      extensions: { cost: { requestedQueryCost: 3 } },
    }), { status: 200 })));

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    const result = await shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    });

    expect(result?.items.map((item) => item.handle)).toEqual([
      "studio",
      "production_ready_export",
    ]);
    expect(result?.items[1]?.usage?.quantity).toBe("0");
    expect(result?.items[1]?.usage?.cost.amount).toBe("0");
  });

  it.each([
    ["Only public apps can access active subscription", "SHOPIFY_PARTNER_APP_NOT_PUBLIC"],
    ["Shop not found", "SHOPIFY_PARTNER_SHOP_NOT_FOUND"],
    ["Feature is not enabled for this organization", "SHOPIFY_PARTNER_ACTIVE_SUBSCRIPTION_FEATURE_UNAVAILABLE"],
    ["App ID is invalid", "SHOPIFY_PARTNER_APP_AUTHORITY_INVALID"],
    ["Shop ID is invalid", "SHOPIFY_PARTNER_SHOP_AUTHORITY_INVALID"],
    ["Cannot query field activeSubscription on type Query", "SHOPIFY_PARTNER_QUERY_UNSUPPORTED"],
    ["Client does not have permission to access this app", "SHOPIFY_PARTNER_API_PERMISSION_DENIED"],
    ["An internal error occurred", "SHOPIFY_PARTNER_API_INTERNAL_ERROR"],
    ["Unexpected system error", "SHOPIFY_PARTNER_API_INTERNAL_ERROR"],
    ["Unexpected execution error", "SHOPIFY_PARTNER_API_GRAPHQL_DENIED"],
  ])("fails closed and classifies GraphQL execution error %s", async (message, expectedCode) => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      errors: [{ message }],
    }), { status: 200 })));

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    await expect(shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    })).rejects.toEqual(expect.objectContaining({
      code: expectedCode,
    }));
  });

  it("classifies Shopify GraphQL extension codes without logging provider messages", async () => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      errors: [{ message: "Request rejected", extensions: { code: "ACCESS_DENIED" } }],
    }), { status: 200 })));

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    await expect(shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    })).rejects.toEqual(expect.objectContaining({
      code: "SHOPIFY_PARTNER_API_PERMISSION_DENIED",
    }));
  });

  it("classifies Shopify numeric internal error codes", async () => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      errors: [{ message: "Request failed", extensions: { code: "500" } }],
    }), { status: 200 })));

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    await expect(shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    })).rejects.toEqual(expect.objectContaining({
      code: "SHOPIFY_PARTNER_API_INTERNAL_ERROR",
    }));
  });

  it("redacts sensitive unknown GraphQL diagnostics before logging", async () => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      errors: [{
        message: "Request 987654 failed at https://partners.shopify.com/path for abcdefghijklmnopqrstuvwxyz0123456789",
      }],
    }), { status: 200 })));

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    await expect(shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    })).rejects.toEqual(expect.objectContaining({
      code: "SHOPIFY_PARTNER_API_GRAPHQL_DENIED",
    }));
    expect(consoleError).toHaveBeenCalledWith("shopify_app_pricing.graphql_denied", {
      diagnostics: ["Request [id] failed at [url] for [opaque-value]"],
      extensionCodes: [],
    });
  });

  it("distinguishes Partner credential rejection from a GraphQL execution denial", async () => {
    process.env.SHOPIFY_PARTNER_ORGANIZATION_ID = "1234";
    process.env.SHOPIFY_PARTNER_ACCESS_TOKEN = "secret-token";
    process.env.SHOPIFY_APP_GID = "gid://shopify/App/403999752193";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    const { shopifyAppPricingProvider } = await import("@/lib/integrations/billing/shopify-app-pricing");
    await expect(shopifyAppPricingProvider.getActiveSubscription({
      appId: "gid://shopify/App/403999752193",
      shopId: "gid://shopify/Shop/5678",
    })).rejects.toEqual(expect.objectContaining({
      code: "SHOPIFY_PARTNER_API_AUTH_DENIED",
    }));
  });
});
