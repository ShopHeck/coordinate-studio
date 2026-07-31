import { describe, expect, it } from "vitest";

import {
  normalizeShopifyOrderCancellation,
  normalizeShopifyPaidOrder,
  normalizeShopifyRefund,
  parseShopifyWebhookJson,
  shopifyPaidOrderPayloadSchema,
} from "@/lib/domain/storefront/shopify-order";

const reference = `csd_${"A".repeat(40)}`;

describe("Shopify paid order normalization", () => {
  it("preserves unsafe-size Shopify identifiers before JSON parsing", () => {
    const parsed = parseShopifyWebhookJson(JSON.stringify({
      id: 123,
      line_items: [],
    }).replace("123", "820982911946154508")) as { id: string };
    expect(parsed.id).toBe("820982911946154508");
  });

  it("normalizes cancellation and refund identifiers without buyer data", () => {
    const cancellation = normalizeShopifyOrderCancellation({
      id: "820982911946154508",
      name: "#1042",
      cancelled_at: "2026-07-31T18:00:00Z",
      financial_status: "refunded",
      email: "must-not-be-projected@example.com",
    });
    const refund = normalizeShopifyRefund({
      id: "900000000000000001",
      order_id: "820982911946154508",
      created_at: "2026-07-31T18:01:00Z",
      refund_line_items: [{
        line_item_id: "487817672276298554",
        quantity: 1,
        line_item: { customer: "must-not-be-projected" },
      }],
    });

    expect(cancellation).toMatchObject({
      externalOrderId: "gid://shopify/Order/820982911946154508",
      financialStatus: "refunded",
    });
    expect(refund).toMatchObject({
      externalRefundId: "gid://shopify/Refund/900000000000000001",
      externalOrderId: "gid://shopify/Order/820982911946154508",
      lines: [{
        externalLineItemId: "gid://shopify/LineItem/487817672276298554",
        quantity: 1,
      }],
    });
    expect(JSON.stringify({ cancellation, refund })).not.toContain("must-not-be-projected");
  });

  it("keeps only the production projection and opaque design reference", () => {
    const order = normalizeShopifyPaidOrder({
      id: "820982911946154508",
      admin_graphql_api_id: "gid://shopify/Order/820982911946154508",
      name: "#1042",
      currency: "usd",
      current_subtotal_price: "49.00",
      current_total_price: "52.43",
      financial_status: "paid",
      processed_at: "2026-07-28T20:00:00Z",
      email: "must-not-be-projected@example.com",
      shipping_address: { address1: "Must not be projected" },
      line_items: [{
        id: "487817672276298554",
        admin_graphql_api_id: "gid://shopify/LineItem/487817672276298554",
        product_id: "788032119674292922",
        variant_id: "704912205188288575",
        quantity: 2,
        price: "24.50",
        properties: [{ name: "_coordinate_studio_design", value: reference }],
      }],
    });

    expect(order).toMatchObject({
      externalOrderLabel: "#1042",
      subtotalCents: 4900,
      totalCents: 5243,
      financialStatus: "paid",
      lines: [{
        externalLineItemId: "gid://shopify/LineItem/487817672276298554",
        externalProductId: "gid://shopify/Product/788032119674292922",
        externalVariantId: "gid://shopify/ProductVariant/704912205188288575",
        quantity: 2,
        unitPriceCents: 2450,
        designReference: reference,
        designReferenceValid: true,
      }],
    });
    expect(JSON.stringify(order)).not.toContain("must-not-be-projected");
  });

  it("distinguishes ordinary lines from malformed personalized lines", () => {
    const base = {
      id: "1",
      name: "#1",
      currency: "USD",
      subtotal_price: "10.00",
      total_price: "10.00",
      financial_status: "paid",
    };
    const order = normalizeShopifyPaidOrder({
      ...base,
      line_items: [
        { id: "1", product_id: "2", variant_id: "3", quantity: 1, price: "10.00", properties: [] },
        { id: "2", product_id: "2", variant_id: "3", quantity: 1, price: "10.00", properties: [{ name: "_coordinate_studio_design", value: "bad" }] },
      ],
    });
    expect(order.lines[0]).toMatchObject({ hasDesignProperty: false, designReference: null });
    expect(order.lines[1]).toMatchObject({ hasDesignProperty: true, designReferenceValid: false });
  });

  it("rejects missing minimal order totals", () => {
    expect(shopifyPaidOrderPayloadSchema.safeParse({
      id: "1",
      name: "#1",
      currency: "USD",
      financial_status: "paid",
      line_items: [],
    }).success).toBe(false);
  });
});
