import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPublicCatalog: vi.fn(),
  resolveShopifyEmbeddedActor: vi.fn(),
  resolveStaffActor: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/catalog-repository", () => ({
  getPublicCatalog: mocks.getPublicCatalog,
}));
vi.mock("@/lib/security/shopify-embedded-access", () => ({
  resolveShopifyEmbeddedActor: mocks.resolveShopifyEmbeddedActor,
  ShopifyEmbeddedAccessError: class ShopifyEmbeddedAccessError extends Error {
    constructor(public readonly code: string) {
      super(code);
    }
  },
  shopifyEmbeddedAccessHttpStatus: () => 403,
}));
vi.mock("@/lib/security/staff-access", () => ({
  resolveStaffActor: mocks.resolveStaffActor,
  StaffAccessError: class StaffAccessError extends Error {
    constructor(public readonly code: string) {
      super(code);
    }
  },
  staffAccessHttpStatus: () => 403,
}));

import { resolveProductionActor } from "@/lib/security/production-access";

const actor = {
  tenantId: "tenant-1",
  tenantName: "Coordinate Studio Dev",
  userId: "user-1",
  email: "operator@example.test",
  displayName: "Test Operator",
  role: "BUSINESS_OWNER",
};

describe("production access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses a Shopify App Bridge session token when Authorization is present", async () => {
    mocks.resolveShopifyEmbeddedActor.mockResolvedValue(actor);
    const request = new Request("https://studio.example.test/api/v1/production/jobs", {
      headers: { authorization: "Bearer session-token" },
    });

    await expect(resolveProductionActor(request, "production:read")).resolves.toEqual(actor);
    expect(mocks.resolveShopifyEmbeddedActor).toHaveBeenCalledWith(request, "production:read");
    expect(mocks.getPublicCatalog).not.toHaveBeenCalled();
    expect(mocks.resolveStaffActor).not.toHaveBeenCalled();
  });

  it("keeps the existing first-party staff-session boundary without Authorization", async () => {
    mocks.getPublicCatalog.mockResolvedValue({ tenant: { id: "tenant-1" } });
    mocks.resolveStaffActor.mockResolvedValue(actor);
    const request = new Request("https://studio.example.test/api/v1/production/jobs");

    await expect(resolveProductionActor(request, "production:manage")).resolves.toEqual(actor);
    expect(mocks.getPublicCatalog).toHaveBeenCalledOnce();
    expect(mocks.resolveStaffActor).toHaveBeenCalledWith("tenant-1", "production:manage");
    expect(mocks.resolveShopifyEmbeddedActor).not.toHaveBeenCalled();
  });
});
