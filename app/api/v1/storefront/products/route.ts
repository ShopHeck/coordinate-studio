import { z } from "zod";

import { browseShopifyCatalog, StorefrontApplicationError } from "@/lib/application/storefront";
import {
  resolveStorefrontCatalogActor,
  storefrontCatalogAccessErrorResponse,
} from "@/lib/security/storefront-catalog-access";

export const dynamic = "force-dynamic";
const querySchema = z.object({
  connectionId: z.string().uuid(),
  after: z.string().max(512).optional(),
  search: z.string().trim().max(100).optional(),
}).strict();
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    const url = new URL(request.url);
    const query = querySchema.parse({
      connectionId: url.searchParams.get("connectionId"),
      after: url.searchParams.get("after") || undefined,
      search: url.searchParams.get("search") || undefined,
    });
    return Response.json({ data: await browseShopifyCatalog(actor, query) }, { headers });
  } catch (error) {
    const accessError = storefrontCatalogAccessErrorResponse(error, headers);
    if (accessError) return accessError;
    if (error instanceof z.ZodError) return Response.json({ error: { code: "INVALID_STOREFRONT_QUERY" } }, { status: 400, headers });
    if (error instanceof StorefrontApplicationError) {
      const status = error.code === "STOREFRONT_CONNECTION_NOT_FOUND" ? 404 : 409;
      return Response.json({ error: { code: error.code } }, { status, headers });
    }
    console.error("storefront_catalog.failed", {
      error: error instanceof Error && /^[A-Z0-9_]+$/.test(error.message)
        ? error.message
        : error instanceof Error
          ? error.name
          : "UnknownError",
    });
    return Response.json({ error: { code: "STOREFRONT_PROVIDER_UNAVAILABLE" } }, { status: 503, headers });
  }
}
