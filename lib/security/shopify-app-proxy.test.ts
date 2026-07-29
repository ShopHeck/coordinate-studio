import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  ShopifyAppProxyError,
  verifyShopifyAppProxyUrl,
} from "@/lib/security/shopify-app-proxy";

const unsignedExample = "https://app.example.com/api/shopify/storefront/session"
  + "?extra=1&extra=2&shop=memory-gifts.myshopify.com&logged_in_customer_id=1"
  + "&path_prefix=%2Fapps%2Fawesome_reviews&timestamp=1317327555";
const message = "extra=1,2logged_in_customer_id=1path_prefix=/apps/awesome_reviewsshop=memory-gifts.myshopify.comtimestamp=1317327555";
const signature = createHmac("sha256", "hush").update(message).digest("hex");
const officialExample = `${unsignedExample}&signature=${signature}`;

describe("Shopify app proxy verification", () => {
  it("accepts Shopify's repeated-parameter signing format", async () => {
    const result = await verifyShopifyAppProxyUrl({
      url: officialExample,
      secret: "hush",
      now: new Date(1_317_327_555_000),
    });
    expect(result).toMatchObject({
      shopDomain: "memory-gifts.myshopify.com",
      loggedInCustomerId: "1",
      pathPrefix: "/apps/awesome_reviews",
    });
  });

  it("rejects tampering and stale requests", async () => {
    await expect(verifyShopifyAppProxyUrl({
      url: officialExample.replace("extra=1", "extra=9"),
      secret: "hush",
      now: new Date(1_317_327_555_000),
    })).rejects.toMatchObject({ code: "SHOPIFY_APP_PROXY_SIGNATURE_INVALID" });

    await expect(verifyShopifyAppProxyUrl({
      url: officialExample,
      secret: "hush",
      now: new Date(1_317_328_000_000),
    })).rejects.toBeInstanceOf(ShopifyAppProxyError);
  });
});
