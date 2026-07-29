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

export async function resolveStorefrontCatalogActor(
  request: Request,
  capability: StaffCapability = "catalog:manage",
): Promise<StaffActor> {
  if (request.headers.has("authorization")) {
    return resolveShopifyEmbeddedActor(request, capability);
  }
  const catalog = await getPublicCatalog();
  return resolveStaffActor(catalog.tenant.id, capability);
}

export function storefrontCatalogAccessErrorResponse(
  error: unknown,
  headers: HeadersInit,
) {
  if (error instanceof ShopifyEmbeddedAccessError) {
    return Response.json(
      { error: { code: error.code } },
      { status: shopifyEmbeddedAccessHttpStatus(error), headers },
    );
  }
  if (error instanceof StaffAccessError) {
    return Response.json(
      { error: { code: error.code } },
      { status: staffAccessHttpStatus(error), headers },
    );
  }
  return null;
}
