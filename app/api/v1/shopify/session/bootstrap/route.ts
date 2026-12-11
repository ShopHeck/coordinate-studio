import { z } from "zod";

import {
  bootstrapVerifiedShopifyMerchant,
  ShopifyEmbeddedApplicationError,
  shopifyEmbeddedApplicationHttpStatus,
} from "@/lib/application/shopify-embedded";
import { getServerEnv } from "@/lib/config/env";
import { ShopifyMerchantRepositoryError } from "@/lib/db/shopify-merchant-repository";
import { ShopifyProviderError, shopifyConfigured } from "@/lib/integrations/storefronts/shopify";
import { verifyShopifyRequestSession } from "@/lib/security/shopify-embedded-access";
import {
  extractShopifyBearerToken,
  ShopifySessionTokenError,
} from "@/lib/security/shopify-session-token";

export const dynamic = "force-dynamic";

const headers = {
  "cache-control": "private, no-store",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

export async function POST(request: Request) {
  const env = getServerEnv();
  if (!shopifyConfigured() || !env.DATABASE_URL) {
    return Response.json({ error: { code: "SHOPIFY_EMBEDDED_NOT_CONFIGURED" } }, { status: 503, headers });
  }
  try {
    const sessionToken = extractShopifyBearerToken(request);
    const session = await verifyShopifyRequestSession(request);
    const data = await bootstrapVerifiedShopifyMerchant({ sessionToken, session });
    return Response.json({ data }, { headers });
  } catch (error) {
    if (error instanceof ShopifySessionTokenError) {
      console.warn("shopify_embedded.session_rejected", { code: error.code, reason: error.reason });
      return Response.json({ error: { code: error.code } }, { status: 401, headers });
    }
    if (error instanceof ShopifyEmbeddedApplicationError || error instanceof ShopifyMerchantRepositoryError) {
      return Response.json({ error: { code: error.code } }, {
        status: shopifyEmbeddedApplicationHttpStatus(error),
        headers,
      });
    }
    if (error instanceof z.ZodError) {
      return Response.json({ error: { code: "SHOPIFY_RESPONSE_INVALID" } }, { status: 503, headers });
    }
    if (error instanceof ShopifyProviderError) {
      return Response.json({ error: { code: error.code } }, { status: 503, headers });
    }
    console.error("shopify_embedded.bootstrap_failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ error: { code: "SHOPIFY_EMBEDDED_BOOTSTRAP_FAILED" } }, { status: 503, headers });
  }
}
