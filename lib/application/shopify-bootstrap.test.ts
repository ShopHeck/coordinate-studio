import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ session: vi.fn(), bootstrap: vi.fn() }));
vi.mock("@/lib/config/env", () => ({ getServerEnv: () => ({ DATABASE_URL: "fixture" }) }));
vi.mock("@/lib/security/shopify-embedded-access", () => ({ verifyShopifyRequestSession: mocks.session }));
vi.mock("@/lib/integrations/storefronts/shopify", () => ({
  shopifyConfigured: () => true, ShopifyProviderError: class extends Error {},
}));
vi.mock("@/lib/db/shopify-merchant-repository", () => ({ ShopifyMerchantRepositoryError: class extends Error {} }));
vi.mock("@/lib/application/shopify-embedded", () => ({
  bootstrapVerifiedShopifyMerchant: mocks.bootstrap,
  ShopifyEmbeddedApplicationError: class extends Error {},
  shopifyEmbeddedApplicationHttpStatus: () => 403,
}));

import { POST } from "@/app/api/v1/shopify/session/bootstrap/route";
import { ShopifySessionTokenError } from "@/lib/security/shopify-session-token";

describe("embedded authentication diagnostics", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs only the fixed failure category and keeps the public response generic", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.session.mockRejectedValue(new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "SIGNATURE"));
    const response = await POST(new Request("https://app.example.test/api/v1/shopify/session/bootstrap", {
      method: "POST", headers: { authorization: "Bearer fixture.payload.signature" },
    }));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error: { code: "SHOPIFY_SESSION_TOKEN_INVALID" } });
    expect(log).toHaveBeenCalledExactlyOnceWith("shopify_embedded.session_rejected", {
      code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "SIGNATURE",
    });
    expect(mocks.bootstrap).not.toHaveBeenCalled();
  });
});
