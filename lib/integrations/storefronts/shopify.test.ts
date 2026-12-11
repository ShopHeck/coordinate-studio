import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getShopifyPaidOrder, ShopifyProviderError } from "@/lib/integrations/storefronts/shopify";

describe("Shopify paid-order GraphQL recovery", () => {
  beforeEach(() => {
    process.env.SHOPIFY_API_VERSION = "2026-07";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normalizes only production-required order and line fields", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: {
        order: {
          id: "gid://shopify/Order/9000000000000001",
          name: "#1042",
          currencyCode: "USD",
          currentSubtotalPriceSet: { shopMoney: { amount: "49.00", currencyCode: "USD" } },
          currentTotalPriceSet: { shopMoney: { amount: "57.00", currencyCode: "USD" } },
          displayFinancialStatus: "PAID",
          processedAt: "2026-08-01T20:41:00Z",
          lineItems: {
            nodes: [{
              id: "gid://shopify/LineItem/8000000000000001",
              product: { id: "gid://shopify/Product/7000000000000001" },
              variant: { id: "gid://shopify/ProductVariant/6000000000000001" },
              quantity: 1,
              originalUnitPriceSet: { shopMoney: { amount: "49.00", currencyCode: "USD" } },
              customAttributes: [{ key: "_coordinate_studio_design", value: `csd_${"a".repeat(40)}` }],
            }],
          },
        },
      },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const order = await getShopifyPaidOrder({
      shopDomain: "coordinate-studio-dev.myshopify.com",
      accessToken: "test-token",
      orderId: "gid://shopify/Order/9000000000000001",
    });

    expect(order).toMatchObject({
      externalOrderId: "gid://shopify/Order/9000000000000001",
      externalOrderLabel: "#1042",
      financialStatus: "paid",
      subtotalCents: 4900,
      totalCents: 5700,
    });
    expect(order.lines[0]).toMatchObject({
      externalLineItemId: "gid://shopify/LineItem/8000000000000001",
      externalProductId: "gid://shopify/Product/7000000000000001",
      externalVariantId: "gid://shopify/ProductVariant/6000000000000001",
      designReferenceValid: true,
      unitPriceCents: 4900,
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("fails closed when Shopify omits the order", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { order: null },
    }), { status: 200, headers: { "content-type": "application/json" } })));

    await expect(getShopifyPaidOrder({
      shopDomain: "coordinate-studio-dev.myshopify.com",
      accessToken: "test-token",
      orderId: "gid://shopify/Order/9000000000000001",
    })).rejects.toMatchObject({ code: "SHOPIFY_RESPONSE_INVALID" } satisfies Partial<ShopifyProviderError>);
  });
});
