import "server-only";

import crypto from "node:crypto";

import { assertShopifyEntitlement } from "@/lib/application/shopify-billing";
import { getShopifyProductBillingTarget } from "@/lib/db/shopify-billing-repository";

import {
  approveStorefrontRenderProfile,
  createCustomStorefrontMediaAsset,
  getStorefrontCalibrationWorkspace,
  getVariantStorefrontUploadContext,
  removeImportedShopifyProduct,
  saveStorefrontVariantCalibration,
  setStorefrontProductPublication,
} from "@/lib/db/storefront-repository";
import {
  storefrontCalibrationSchema,
  storefrontProfileApprovalSchema,
  storefrontPublicationSchema,
} from "@/lib/domain/catalog/calibration";
import { uploadCustomStorefrontImage } from "@/lib/integrations/storage/storefront-media";
import type { StaffActor } from "@/lib/security/staff-access";

export function loadStorefrontCalibrationWorkspace(actor: StaffActor) {
  return getStorefrontCalibrationWorkspace(actor.tenantId);
}

export function saveStorefrontCalibration(
  actor: StaffActor,
  productVariantId: string,
  rawInput: unknown,
) {
  return saveStorefrontVariantCalibration({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    productVariantId,
    calibration: storefrontCalibrationSchema.parse(rawInput),
  });
}

export function approveStorefrontCalibration(
  actor: StaffActor,
  productVariantId: string,
  rawInput: unknown,
) {
  const input = storefrontProfileApprovalSchema.parse(rawInput);
  return approveStorefrontRenderProfile({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    productVariantId,
    profileId: input.profileId,
    expectedUpdatedAt: input.expectedUpdatedAt,
  });
}

export async function changeStorefrontProductPublication(
  actor: StaffActor,
  productId: string,
  rawInput: unknown,
) {
  const input = storefrontPublicationSchema.parse(rawInput);
  let billingCeiling;
  if (input.action === "publish") {
    // Both Shopify sessions and staff cookies follow the same server-owned check.
    const target = await getShopifyProductBillingTarget(actor.tenantId, productId);
    const entitlements = await assertShopifyEntitlement({
      tenantId: actor.tenantId, ...target, feature: "catalog:publish",
    });
    if (entitlements) billingCeiling = { connectionId: target.connectionId, maxProducts: entitlements.maxPublishedProducts };
  }
  return setStorefrontProductPublication({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    productId,
    action: input.action,
    billingCeiling,
  });
}

export function removeStorefrontCalibrationProduct(
  actor: StaffActor,
  productId: string,
) {
  return removeImportedShopifyProduct({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    productId,
  });
}

export async function uploadStorefrontVariantCustomMedia(
  actor: StaffActor,
  productVariantId: string,
  input: {
    bytes: Uint8Array;
    widthPx: number | null;
    heightPx: number | null;
    altText: string | null;
    kind: "upload" | "studio_plate";
  },
) {
  const context = await getVariantStorefrontUploadContext(actor.tenantId, productVariantId);
  const prefix = input.kind === "studio_plate" ? "studio-plate" : "custom-upload";
  const externalMediaId = `${prefix}-${crypto.randomUUID()}`;
  const uploaded = await uploadCustomStorefrontImage({
    tenantId: actor.tenantId,
    connectionId: context.connectionId,
    externalMediaId,
    bytes: input.bytes,
  });
  return createCustomStorefrontMediaAsset({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    productId: context.productId,
    productVariantId: context.productVariantId,
    connectionId: context.connectionId,
    externalMediaId,
    storagePath: uploaded.storagePath,
    publicUrl: uploaded.publicUrl,
    checksum: uploaded.checksum,
    contentType: uploaded.contentType,
    widthPx: input.widthPx,
    heightPx: input.heightPx,
    altText: input.altText,
    kind: input.kind,
  });
}
