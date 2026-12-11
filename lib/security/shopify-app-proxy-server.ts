import "server-only";

import { shopifyInboundClientSecrets } from "@/lib/security/shopify-client-secrets";
import { verifyShopifyAppProxyUrl } from "@/lib/security/shopify-app-proxy";

export async function verifyShopifyAppProxyRequest(request: Request) {
  let lastError: unknown;
  for (const secret of shopifyInboundClientSecrets()) {
    try {
      return await verifyShopifyAppProxyUrl({ url: request.url, secret });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
