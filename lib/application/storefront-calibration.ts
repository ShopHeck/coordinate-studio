import "server-only";

import {
  approveStorefrontRenderProfile,
  getStorefrontCalibrationWorkspace,
  saveStorefrontVariantCalibration,
  setStorefrontProductPublication,
} from "@/lib/db/storefront-repository";
import {
  storefrontCalibrationSchema,
  storefrontProfileApprovalSchema,
  storefrontPublicationSchema,
} from "@/lib/domain/catalog/calibration";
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

export function changeStorefrontProductPublication(
  actor: StaffActor,
  productId: string,
  rawInput: unknown,
) {
  const input = storefrontPublicationSchema.parse(rawInput);
  return setStorefrontProductPublication({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    productId,
    action: input.action,
  });
}
