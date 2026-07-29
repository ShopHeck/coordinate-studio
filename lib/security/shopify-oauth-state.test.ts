import { describe, expect, it } from "vitest";

import { createShopifyOAuthState, verifyShopifyOAuthState } from "@/lib/security/shopify-oauth-state";

const secret = "a-test-secret-that-is-long-enough-for-session-state";
const payload = {
  tenantId: "00000000-0000-4000-8000-000000000001",
  userId: "00000000-0000-4000-8000-000000000002",
  shopDomain: "our-coordinates.myshopify.com",
  nonce: "a".repeat(64),
  expiresAt: 2_000_000,
} as const;

describe("Shopify OAuth state", () => {
  it("round-trips a signed tenant and actor binding", async () => {
    const state = await createShopifyOAuthState(payload, secret);
    await expect(verifyShopifyOAuthState(state, secret, 1_000_000)).resolves.toEqual(payload);
  });

  it("rejects tampering and expiration", async () => {
    const state = await createShopifyOAuthState(payload, secret);
    await expect(verifyShopifyOAuthState(`${state}x`, secret, 1_000_000)).resolves.toBeNull();
    await expect(verifyShopifyOAuthState(state, secret, payload.expiresAt)).resolves.toBeNull();
  });
});
