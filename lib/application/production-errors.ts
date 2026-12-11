import "server-only";

import { ShopifyBillingApplicationError } from "@/lib/application/shopify-billing";
import { ProductionExportServiceError } from "@/lib/application/production";
import { ProductionRepositoryError } from "@/lib/db/production-repository";
import { StaffAccessError, staffAccessHttpStatus } from "@/lib/security/staff-access";

export const productionResponseHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

const messages: Record<string, string> = {
  STAFF_AUTH_NOT_CONFIGURED: "Staff authentication is not configured.",
  STAFF_AUTH_REQUIRED: "Sign in with a staff account to continue.",
  STAFF_MEMBERSHIP_REQUIRED: "An active staff membership is required.",
  STAFF_CAPABILITY_REQUIRED: "Your staff role cannot perform this action.",
  PRODUCTION_JOB_NOT_FOUND: "The production job was not found.",
  PRODUCTION_ORDER_NOT_FOUND: "The production order was not found.",
  PRODUCTION_VERSION_CONFLICT: "This job changed. Refresh before trying again.",
  INVALID_PRODUCTION_JOB_TRANSITION: "That production status change is not allowed.",
  QUALITY_CONTROL_ACTION_REQUIRED: "Use the quality-control action for this status change.",
  PRODUCTION_SNAPSHOT_INVALID: "The approved production snapshot is invalid.",
  PRODUCTION_EXPORT_NOT_ALLOWED: "Review the job before generating a production export.",
  PRODUCTION_FILE_NOT_FOUND: "The production file was not found.",
  PRODUCTION_FILE_NOT_READY: "The production file is not ready to download.",
  PRODUCTION_IDEMPOTENCY_CONFLICT: "That export request key was already used for another file.",
  PRODUCTION_MACHINE_NOT_FOUND: "The selected machine profile is unavailable.",
  PRODUCTION_STORAGE_NOT_CONFIGURED: "Private production storage is not configured.",
  PRODUCTION_STORAGE_UNAVAILABLE: "Private production storage is temporarily unavailable.",
  PRODUCTION_STORAGE_CONFLICT: "The stored production file did not match its checksum.",
  SHOPIFY_SUBSCRIPTION_REQUIRED: "An active Shopify plan is required for production exports.",
  SHOPIFY_BILLING_SYNC_FAILED: "Shopify could not verify the plan. Refresh the verified plan and retry; no new export was created.",
  SHOPIFY_PLAN_LIMIT_REACHED: "The included production export allowance has been reached. Choose a higher Shopify plan to continue.",
};

export function productionErrorResponse(error: unknown) {
  let code = "PRODUCTION_REQUEST_FAILED";
  let status = 500;
  if (error instanceof StaffAccessError) {
    code = error.code;
    status = staffAccessHttpStatus(error);
  } else if (error instanceof ProductionRepositoryError) {
    code = error.code;
    if (["PRODUCTION_JOB_NOT_FOUND", "PRODUCTION_ORDER_NOT_FOUND", "PRODUCTION_FILE_NOT_FOUND"].includes(code)) status = 404;
    else if (["PRODUCTION_VERSION_CONFLICT", "INVALID_PRODUCTION_JOB_TRANSITION", "QUALITY_CONTROL_ACTION_REQUIRED", "PRODUCTION_IDEMPOTENCY_CONFLICT"].includes(code)) status = 409;
    else if (code === "PRODUCTION_MACHINE_NOT_FOUND") status = 400;
    else status = 422;
  } else if (error instanceof ProductionExportServiceError) {
    code = error.code;
    status = code === "PRODUCTION_STORAGE_NOT_CONFIGURED" ? 503 : 502;
  } else if (error instanceof ShopifyBillingApplicationError) {
    code = error.code;
    status = code === "SHOPIFY_BILLING_SYNC_FAILED" ? 503 : code === "SHOPIFY_PLAN_LIMIT_REACHED" ? 409 : 402;
  }
  return Response.json(
    { error: { code, message: messages[code] ?? "The production request could not be completed." } },
    { status, headers: productionResponseHeaders },
  );
}
