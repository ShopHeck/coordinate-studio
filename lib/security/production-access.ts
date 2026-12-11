import "server-only";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import {
  resolveShopifyEmbeddedActor,
  ShopifyEmbeddedAccessError,
  shopifyEmbeddedAccessHttpStatus,
} from "@/lib/security/shopify-embedded-access";
import {
  resolveStaffActor,
  StaffAccessError,
  staffAccessHttpStatus,
  type StaffActor,
  type StaffCapability,
} from "@/lib/security/staff-access";

/**
 * Production endpoints support both first-party staff sessions and Shopify
 * App Bridge session tokens. In both cases the tenant is resolved on the
 * server; no tenant identifier supplied by the browser is trusted.
 */
export async function resolveProductionActor(
  request: Request,
  capability: StaffCapability,
): Promise<StaffActor> {
  if (request.headers.has("authorization")) {
    return resolveShopifyEmbeddedActor(request, capability);
  }
  const catalog = await getPublicCatalog();
  return resolveStaffActor(catalog.tenant.id, capability);
}

export function productionAccessErrorResponse(
  error: unknown,
  headers: HeadersInit,
) {
  if (error instanceof ShopifyEmbeddedAccessError) {
    return Response.json(
      { error: { code: error.code, message: "Shopify could not authorize this production action." } },
      { status: shopifyEmbeddedAccessHttpStatus(error), headers },
    );
  }
  if (error instanceof StaffAccessError) {
    return Response.json(
      { error: { code: error.code, message: "This production action is not available to the current staff member." } },
      { status: staffAccessHttpStatus(error), headers },
    );
  }
  return null;
}
