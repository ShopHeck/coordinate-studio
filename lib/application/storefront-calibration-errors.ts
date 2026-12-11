import { z } from "zod";

import { ShopifyBillingApplicationError } from "@/lib/application/shopify-billing";
import { ShopifyBillingRepositoryError } from "@/lib/db/shopify-billing-repository";
import { StorefrontCalibrationRepositoryError } from "@/lib/db/storefront-repository";
import { StorefrontMediaError } from "@/lib/integrations/storage/storefront-media";
import { storefrontCatalogAccessErrorResponse } from "@/lib/security/storefront-catalog-access";

export const storefrontCalibrationResponseHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

export function storefrontCalibrationErrorResponse(error: unknown) {
  const accessError = storefrontCatalogAccessErrorResponse(
    error,
    storefrontCalibrationResponseHeaders,
  );
  if (accessError) return accessError;
  if (error instanceof z.ZodError) {
    return Response.json(
      {
        error: {
          code: "INVALID_STOREFRONT_CALIBRATION",
          fields: error.flatten().fieldErrors,
        },
      },
      { status: 400, headers: storefrontCalibrationResponseHeaders },
    );
  }
  if (error instanceof StorefrontMediaError) {
    const status = error.code === "STOREFRONT_MEDIA_TOO_LARGE"
      ? 413
      : error.code === "STOREFRONT_MEDIA_UNSUPPORTED_TYPE" || error.code === "STOREFRONT_MEDIA_INVALID_SOURCE"
        ? 415
        : 503;
    return Response.json(
      { error: { code: error.code } },
      { status, headers: storefrontCalibrationResponseHeaders },
    );
  }
  if (error instanceof StorefrontCalibrationRepositoryError) {
    const status = error.code === "STOREFRONT_CALIBRATION_NOT_FOUND"
      ? 404
      : error.code === "STOREFRONT_CALIBRATION_INCOMPLETE"
        || error.code === "STOREFRONT_MEDIA_NOT_READY"
        || error.code === "STOREFRONT_MATERIAL_NOT_FOUND"
        || error.code === "STOREFRONT_TEMPLATE_NOT_FOUND"
        || error.code === "STOREFRONT_TEMPLATE_INCOMPATIBLE"
        ? 422
        : 409;
    return Response.json(
      {
        error: {
          code: error.code,
          details: error.code === "STOREFRONT_PUBLICATION_NOT_READY"
            ? error.details
            : undefined,
        },
      },
      { status, headers: storefrontCalibrationResponseHeaders },
    );
  }
  if (
    error instanceof ShopifyBillingApplicationError
    || error instanceof ShopifyBillingRepositoryError
  ) {
    return Response.json(
      { error: { code: error.code } },
      { status: error.code === "SHOPIFY_BILLING_SYNC_FAILED" ? 503 : error.code === "SHOPIFY_PLAN_LIMIT_REACHED" ? 409 : 402, headers: storefrontCalibrationResponseHeaders },
    );
  }
  console.error("storefront_calibration.failed", {
    error: error instanceof Error ? error.name : "UnknownError",
  });
  return Response.json(
    { error: { code: "STOREFRONT_CALIBRATION_FAILED" } },
    { status: 503, headers: storefrontCalibrationResponseHeaders },
  );
}
