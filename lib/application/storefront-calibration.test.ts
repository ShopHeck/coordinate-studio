import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffActor } from "@/lib/security/staff-access";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  target: vi.fn(),
  entitlement: vi.fn(),
  publication: vi.fn(),
  removeProduct: vi.fn(),
  uploadContext: vi.fn(),
  createCustomMedia: vi.fn(),
  uploadCustomImage: vi.fn(),
}));

vi.mock("@/lib/db/shopify-billing-repository", () => ({ getShopifyProductBillingTarget: mocks.target }));
vi.mock("@/lib/application/shopify-billing", () => ({ assertShopifyEntitlement: mocks.entitlement }));
vi.mock("@/lib/db/storefront-repository", () => ({
  setStorefrontProductPublication: mocks.publication,
  removeImportedShopifyProduct: mocks.removeProduct,
  getVariantStorefrontUploadContext: mocks.uploadContext,
  createCustomStorefrontMediaAsset: mocks.createCustomMedia,
  getStorefrontCalibrationWorkspace: vi.fn(),
  saveStorefrontVariantCalibration: vi.fn(),
  approveStorefrontRenderProfile: vi.fn(),
  StorefrontCalibrationRepositoryError: class StorefrontCalibrationRepositoryError extends Error {
    constructor(public readonly code: string, public readonly details?: unknown) {
      super(code);
    }
  },
}));
vi.mock("@/lib/integrations/storage/storefront-media", () => ({
  uploadCustomStorefrontImage: mocks.uploadCustomImage,
  StorefrontMediaError: class StorefrontMediaError extends Error {
    constructor(public readonly code: string) {
      super(code);
    }
  },
}));

const actor: StaffActor = {
  tenantId: "trusted-tenant",
  tenantName: "Fixture",
  userId: "operator",
  email: null,
  displayName: null,
  role: "BUSINESS_OWNER",
};

describe("publication billing boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.target.mockResolvedValue({ connectionId: "trusted-connection", alreadyPublished: false });
    mocks.entitlement.mockResolvedValue({ maxPublishedProducts: 3 });
    mocks.publication.mockResolvedValue({ status: "ACTIVE" });
  });

  it("checks the product's trusted connection independent of authentication transport", async () => {
    const { changeStorefrontProductPublication } = await import("@/lib/application/storefront-calibration");
    await changeStorefrontProductPublication(actor, "product", { action: "publish" });
    expect(mocks.target).toHaveBeenCalledWith("trusted-tenant", "product");
    expect(mocks.entitlement).toHaveBeenCalledWith({
      tenantId: "trusted-tenant",
      connectionId: "trusted-connection",
      alreadyPublished: false,
      feature: "catalog:publish",
    });
    expect(mocks.publication).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: "trusted-tenant",
      billingCeiling: { connectionId: "trusted-connection", maxProducts: 3 },
    }));
  });

  it("does not publish if billing verification fails", async () => {
    mocks.entitlement.mockRejectedValue(new Error("SHOPIFY_SUBSCRIPTION_REQUIRED"));
    const { changeStorefrontProductPublication } = await import("@/lib/application/storefront-calibration");
    await expect(changeStorefrontProductPublication(actor, "product", { action: "publish" })).rejects.toThrow("SHOPIFY_SUBSCRIPTION_REQUIRED");
    expect(mocks.publication).not.toHaveBeenCalled();
  });

  it("keeps safe unpublishing available without a paid plan", async () => {
    const { changeStorefrontProductPublication } = await import("@/lib/application/storefront-calibration");
    await changeStorefrontProductPublication(actor, "product", { action: "unpublish" });
    expect(mocks.entitlement).not.toHaveBeenCalled();
    expect(mocks.target).not.toHaveBeenCalled();
    expect(mocks.publication).toHaveBeenCalledWith(expect.objectContaining({ action: "unpublish" }));
  });
});

describe("calibration queue removal and custom preview media", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.removeProduct.mockResolvedValue({ productId: "prod-1", status: "ARCHIVED" });
    mocks.uploadContext.mockResolvedValue({
      productId: "prod-1",
      productVariantId: "var-1",
      connectionId: "conn-1",
    });
    mocks.uploadCustomImage.mockResolvedValue({
      storagePath: "trusted-tenant/conn-1/custom/abc.png",
      publicUrl: "https://storage.example/abc.png",
      checksum: "abc123",
      contentType: "image/png",
      byteSize: 2048,
    });
    mocks.createCustomMedia.mockResolvedValue({
      asset: {
        id: "asset-1",
        imageUrl: "https://storage.example/abc.png",
        checksum: "abc123",
        widthPx: 1200,
        heightPx: 900,
        altText: "Blank photo · Bar",
        version: 1,
      },
      profile: {
        id: "prof-1",
        version: 1,
        status: "DRAFT",
        updatedAt: "2026-12-10T10:00:00.000Z",
      },
    });
  });

  it("removes a product from the calibration queue scoped to the actor tenant without billing gates", async () => {
    const { removeStorefrontCalibrationProduct } = await import("@/lib/application/storefront-calibration");
    const result = await removeStorefrontCalibrationProduct(actor, "prod-1");
    expect(result).toEqual({ productId: "prod-1", status: "ARCHIVED" });
    expect(mocks.removeProduct).toHaveBeenCalledWith({
      tenantId: "trusted-tenant",
      actorUserId: "operator",
      productId: "prod-1",
    });
    expect(mocks.entitlement).not.toHaveBeenCalled();
  });

  it("uploads a private blank preview photo and registers a ready media asset", async () => {
    const { uploadStorefrontVariantCustomMedia } = await import("@/lib/application/storefront-calibration");
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const result = await uploadStorefrontVariantCustomMedia(actor, "var-1", {
      bytes,
      widthPx: 1200,
      heightPx: 900,
      altText: "Blank photo · Bar",
      kind: "upload",
    });
    expect(mocks.uploadContext).toHaveBeenCalledWith("trusted-tenant", "var-1");
    expect(mocks.uploadCustomImage).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: "trusted-tenant",
      connectionId: "conn-1",
      externalMediaId: expect.stringMatching(/^custom-upload-/),
      bytes,
    }));
    expect(mocks.createCustomMedia).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: "trusted-tenant",
      actorUserId: "operator",
      productId: "prod-1",
      productVariantId: "var-1",
      connectionId: "conn-1",
      externalMediaId: expect.stringMatching(/^custom-upload-/),
      storagePath: "trusted-tenant/conn-1/custom/abc.png",
      publicUrl: "https://storage.example/abc.png",
      checksum: "abc123",
      contentType: "image/png",
      widthPx: 1200,
      heightPx: 900,
      altText: "Blank photo · Bar",
      kind: "upload",
    }));
    expect(result.asset.id).toBe("asset-1");
  });

  it("tags generated Studio Proof Plates with the studio-plate prefix and kind", async () => {
    const { uploadStorefrontVariantCustomMedia } = await import("@/lib/application/storefront-calibration");
    await uploadStorefrontVariantCustomMedia(actor, "var-1", {
      bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      widthPx: 1200,
      heightPx: 900,
      altText: "Studio Plate · Horizontal Bar · 18k Gold",
      kind: "studio_plate",
    });
    expect(mocks.uploadCustomImage).toHaveBeenCalledWith(expect.objectContaining({
      externalMediaId: expect.stringMatching(/^studio-plate-/),
    }));
    expect(mocks.createCustomMedia).toHaveBeenCalledWith(expect.objectContaining({
      externalMediaId: expect.stringMatching(/^studio-plate-/),
      kind: "studio_plate",
      altText: "Studio Plate · Horizontal Bar · 18k Gold",
    }));
  });

  it("does not register a media asset when storage upload rejects the file", async () => {
    const { StorefrontMediaError } = await import("@/lib/integrations/storage/storefront-media");
    mocks.uploadCustomImage.mockRejectedValue(new StorefrontMediaError("STOREFRONT_MEDIA_UNSUPPORTED_TYPE"));
    const { uploadStorefrontVariantCustomMedia } = await import("@/lib/application/storefront-calibration");
    await expect(uploadStorefrontVariantCustomMedia(actor, "var-1", {
      bytes: new Uint8Array([1, 2, 3]),
      widthPx: null,
      heightPx: null,
      altText: "invalid.txt",
      kind: "upload",
    })).rejects.toThrow("STOREFRONT_MEDIA_UNSUPPORTED_TYPE");
    expect(mocks.createCustomMedia).not.toHaveBeenCalled();
  });

  it("maps StorefrontMediaError codes to the expected HTTP status codes", async () => {
    const { StorefrontMediaError } = await import("@/lib/integrations/storage/storefront-media");
    const { storefrontCalibrationErrorResponse } = await import("@/lib/application/storefront-calibration-errors");

    const tooLarge = storefrontCalibrationErrorResponse(new StorefrontMediaError("STOREFRONT_MEDIA_TOO_LARGE"));
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toEqual({ error: { code: "STOREFRONT_MEDIA_TOO_LARGE" } });

    const unsupported = storefrontCalibrationErrorResponse(new StorefrontMediaError("STOREFRONT_MEDIA_UNSUPPORTED_TYPE"));
    expect(unsupported.status).toBe(415);
    expect(await unsupported.json()).toEqual({ error: { code: "STOREFRONT_MEDIA_UNSUPPORTED_TYPE" } });

    const unavailable = storefrontCalibrationErrorResponse(new StorefrontMediaError("STOREFRONT_MEDIA_UNAVAILABLE"));
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ error: { code: "STOREFRONT_MEDIA_UNAVAILABLE" } });
  });
});
