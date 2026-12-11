import "server-only";

import { requireEnv } from "@/lib/config/env";
import { shopifyInboundClientSecrets } from "@/lib/security/shopify-client-secrets";
import {
  extractShopifyBearerToken,
  verifyShopifyBuyerSessionToken,
} from "@/lib/security/shopify-session-token";

/**
 * Verifies a checkout / customer-account extension request. The result is the
 * shop only: it grants no tenant, staff, order-state, or money authority.
 */
export async function verifyShopifyBuyerRequest(request: Request) {
  const token = extractShopifyBearerToken(request);
  let lastError: unknown;
  for (const clientSecret of shopifyInboundClientSecrets()) {
    try {
      return await verifyShopifyBuyerSessionToken({
        token,
        clientId: requireEnv("SHOPIFY_CLIENT_ID"),
        clientSecret,
      });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
