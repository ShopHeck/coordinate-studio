import { NextResponse } from "next/server";
import { z } from "zod";

import { applicationBaseUrl } from "@/lib/config/env";
import { isFreshShopifyInstallTimestamp, shopifyShopDomainSchema } from "@/lib/domain/storefront/product";
import { shopifyConfigured, verifyShopifyOAuthQuery } from "@/lib/integrations/storefronts/shopify";
import {
  enforceNetworkRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

const installQuerySchema = z.object({
  shop: shopifyShopDomainSchema,
  timestamp: z.coerce.number().int().positive(),
  hmac: z.string().regex(/^[a-f0-9]{64}$/i),
}).passthrough();

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(request: Request) {
  if (!shopifyConfigured()) {
    return Response.json({ error: { code: "SHOPIFY_NOT_CONFIGURED" } }, { status: 503, headers });
  }

  try {
    await enforceNetworkRateLimit(request, requestRateLimitPolicies.shopifyInstall);
    const url = new URL(request.url);
    const query = installQuerySchema.parse(Object.fromEntries(url.searchParams));
    const authentic = await verifyShopifyOAuthQuery(url.searchParams);
    if (!authentic || !isFreshShopifyInstallTimestamp(query.timestamp)) {
      return Response.json({ error: { code: "INVALID_SHOPIFY_INSTALL_REQUEST" } }, { status: 401, headers });
    }

    const destination = new URL("/dashboard/products", applicationBaseUrl(request.url));
    destination.searchParams.set("shop", query.shop);
    destination.searchParams.set("shopify", "install");
    const response = NextResponse.redirect(destination, 303);
    response.headers.set("cache-control", "private, no-store");
    return response;
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof z.ZodError) {
      return Response.json({ error: { code: "INVALID_SHOPIFY_INSTALL_REQUEST" } }, { status: 400, headers });
    }
    console.error("shopify_install.failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: { code: "SHOPIFY_INSTALL_UNAVAILABLE" } }, { status: 503, headers });
  }
}
