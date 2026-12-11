import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ actor: vi.fn(), session: vi.fn(), connection: vi.fn(), workspace: vi.fn(), billing: vi.fn(), files: vi.fn(), limit: vi.fn() }));
vi.mock("@/lib/security/shopify-embedded-access", () => ({ resolveShopifyEmbeddedActor: mocks.actor, verifyShopifyRequestSession: mocks.session }));
vi.mock("@/lib/security/shopify-session-token", () => ({ ShopifySessionTokenError: class extends Error {} }));
vi.mock("@/lib/db/shopify-billing-repository", () => ({ getShopifyBillingConnection: mocks.connection }));
vi.mock("@/lib/db/shopify-onboarding-repository", () => ({ countReadyShopifyProductionFiles: mocks.files }));
vi.mock("@/lib/db/storefront-repository", () => ({ getStorefrontCalibrationWorkspace: mocks.workspace }));
vi.mock("@/lib/application/shopify-billing", () => ({ getShopifyBillingView: mocks.billing }));
vi.mock("@/lib/application/storefront-calibration-errors", () => ({ storefrontCalibrationResponseHeaders: { "cache-control": "private, no-store" }, storefrontCalibrationErrorResponse: () => Response.json({ error: { code: "ACCESS_DENIED" } }, { status: 403 }) }));
vi.mock("@/lib/security/request-rate-limit", () => ({ enforceRequestRateLimit: mocks.limit, requestRateLimitErrorResponse: () => null, requestRateLimitPolicies: { shopifyBillingRead: {} } }));

describe("Shopify onboarding API authority", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.actor.mockResolvedValue({ tenantId: "trusted-tenant" });
    mocks.session.mockResolvedValue({ shopDomain: "fixture.myshopify.com" });
    mocks.connection.mockResolvedValue({ id: "trusted-connection" });
    mocks.billing.mockResolvedValue({ canUsePaidFeatures: true });
    mocks.files.mockResolvedValue(0);
    mocks.workspace.mockResolvedValue({ products: [
      { connectionId: "trusted-connection", status: "DRAFT", readiness: { ready: false } },
      { connectionId: "another-connection", status: "ACTIVE", readiness: { ready: true } },
    ] });
  });
  it("ignores caller-supplied identity and reports only the verified store's evidence", async () => {
    const { GET } = await import("@/app/api/v1/shopify/onboarding/route");
    const response = await GET(new Request("https://example.test/api/v1/shopify/onboarding?tenantId=other&connectionId=another-connection"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const { data } = await response.json();
    expect(data.nextStepId).toBe("calibrate");
    expect(data.steps.find((step: { id: string }) => step.id === "publish").status).toBe("blocked");
    expect(mocks.workspace).toHaveBeenCalledWith("trusted-tenant");
    expect(mocks.files).toHaveBeenCalledWith("trusted-tenant", "trusted-connection");
    expect(JSON.stringify(data)).not.toMatch(/tenantId|customerEmail|formattedCoordinates|storagePath/);
  });
  it("does not read tenant data when access is denied", async () => {
    mocks.actor.mockRejectedValue(new Error("denied"));
    const { GET } = await import("@/app/api/v1/shopify/onboarding/route");
    expect((await GET(new Request("https://example.test/api/v1/shopify/onboarding"))).status).toBe(403);
    expect(mocks.workspace).not.toHaveBeenCalled();
    expect(mocks.files).not.toHaveBeenCalled();
  });
});
