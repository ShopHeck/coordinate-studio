import { describe, expect, it } from "vitest";

import { normalizeShopifyInboundSecrets } from "@/lib/security/shopify-client-secrets";

describe("Shopify client-secret rotation", () => {
  it("keeps the current secret first and accepts the previous secret during overlap", () => {
    expect(normalizeShopifyInboundSecrets({
      current: "new-client-secret",
      previous: "old-client-secret",
    })).toEqual(["new-client-secret", "old-client-secret"]);
  });

  it("does not duplicate the current secret", () => {
    expect(normalizeShopifyInboundSecrets({
      current: "same-client-secret",
      previous: "same-client-secret",
    })).toEqual(["same-client-secret"]);
  });
});
