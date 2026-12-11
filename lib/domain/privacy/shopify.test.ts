import { describe, expect, it } from "vitest";

import {
  buildShopifyPrivacyReferences,
  normalizeShopifyPrivacyRequest,
  parseShopifyPrivacyJson,
  shopifyPrivacyDueAt,
} from "@/lib/domain/privacy/shopify";

describe("Shopify privacy request normalization", () => {
  it("preserves large Shopify identifiers without retaining customer contact fields", async () => {
    const raw = JSON.stringify({
      shop_id: 954889,
      shop_domain: "example-store.myshopify.com",
      orders_requested: ["9007199254740993123", 280263],
      customer: {
        id: "9007199254740993999",
        email: "private@example.com",
        phone: "555-0100",
      },
      data_request: { id: "9007199254740993777" },
    });
    const normalized = normalizeShopifyPrivacyRequest(
      "customers/data_request",
      parseShopifyPrivacyJson(raw),
    );
    expect(normalized).toEqual({
      topic: "customers/data_request",
      shopId: "954889",
      shopDomain: "example-store.myshopify.com",
      providerRequestId: "9007199254740993777",
      subjectExternalId: "9007199254740993999",
      externalOrderIds: [
        "gid://shopify/Order/9007199254740993123",
        "gid://shopify/Order/280263",
      ],
    });

    const references = await buildShopifyPrivacyReferences("connection-id", normalized);
    expect(references.subjectReferenceHash).toMatch(/^[a-f0-9]{64}$/);
    expect(references.resourceReferenceHashes).toHaveLength(2);
    expect(JSON.stringify(references)).not.toContain("private@example.com");
    expect(JSON.stringify(references)).not.toContain("9007199254740993999");
  });

  it("normalizes customer and shop redaction payloads", () => {
    const customer = normalizeShopifyPrivacyRequest("customers/redact", {
      shop_id: "10",
      shop_domain: "example.myshopify.com",
      customer: { id: "20", email: "discarded@example.com" },
      orders_to_redact: ["30"],
    });
    const shop = normalizeShopifyPrivacyRequest("shop/redact", {
      shop_id: "10",
      shop_domain: "example.myshopify.com",
    });
    expect(customer.externalOrderIds).toEqual(["gid://shopify/Order/30"]);
    expect(shop.subjectExternalId).toBe("10");
    expect(shop.externalOrderIds).toEqual([]);
  });

  it("uses the HMAC-verified header domain for Shopify CLI sample payloads only", () => {
    const sample = normalizeShopifyPrivacyRequest(
      "customers/data_request",
      {
        shop_id: 954889,
        shop_domain: "{shop}.myshopify.com",
        orders_requested: [299938],
        customer: { id: 191167 },
        data_request: { id: 9999 },
      },
      { trustedShopDomain: "shop.myshopify.com" },
    );
    expect(sample.shopDomain).toBe("shop.myshopify.com");

    const mismatched = normalizeShopifyPrivacyRequest(
      "shop/redact",
      { shop_id: 954889, shop_domain: "wrong.myshopify.com" },
      { trustedShopDomain: "shop.myshopify.com" },
    );
    expect(mismatched.shopDomain).toBe("wrong.myshopify.com");
  });

  it("sets the Shopify completion deadline to thirty days", () => {
    expect(shopifyPrivacyDueAt(new Date("2026-07-29T12:00:00.000Z")).toISOString())
      .toBe("2026-08-28T12:00:00.000Z");
  });
});
