import { z } from "zod";

import { importSelectedShopifyProducts, StorefrontApplicationError } from "@/lib/application/storefront";
import {
  resolveStorefrontCatalogActor,
  storefrontCatalogAccessErrorResponse,
} from "@/lib/security/storefront-catalog-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function POST(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.storefrontImport,
      subject: `tenant:${actor.tenantId}`,
    });
    const result = await importSelectedShopifyProducts(actor, await request.json());
    return Response.json({ data: result }, { status: result?.status === "RUNNING" ? 202 : 200, headers });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    const accessError = storefrontCatalogAccessErrorResponse(error, headers);
    if (accessError) return accessError;
    if (error instanceof z.ZodError) return Response.json({ error: { code: "INVALID_STOREFRONT_IMPORT" } }, { status: 400, headers });
    if (error instanceof StorefrontApplicationError) return Response.json({ error: { code: error.code } }, { status: 409, headers });
    console.error("storefront_import.failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: { code: "STOREFRONT_IMPORT_FAILED" } }, { status: 503, headers });
  }
}
