import { describe, expect, it } from "vitest";

import {
  normalizeShopifyMediaNodes,
  shopifyMediaNodeSchema,
} from "@/lib/domain/storefront/media";

describe("Shopify product media normalization", () => {
  it("keeps MediaImage nodes and ignores video or other unsupported media", () => {
    const nodes = [
      {
        id: "gid://shopify/MediaImage/1",
        image: {
          id: "gid://shopify/ImageSource/1",
          url: "https://cdn.shopify.com/image.jpg",
          altText: "Pendant",
          width: 1200,
          height: 900,
        },
      },
      {},
    ].map((node) => shopifyMediaNodeSchema.parse(node));

    expect(normalizeShopifyMediaNodes(nodes)).toEqual([{
      id: "gid://shopify/MediaImage/1",
      url: "https://cdn.shopify.com/image.jpg",
      altText: "Pendant",
      width: 1200,
      height: 900,
    }]);
  });
});
