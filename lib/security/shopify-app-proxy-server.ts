import "server-only";

import { requireEnv } from "@/lib/config/env";
import { verifyShopifyAppProxyUrl } from "@/lib/security/shopify-app-proxy";

export function verifyShopifyAppProxyRequest(request: Request) {
  return verifyShopifyAppProxyUrl({
    url: request.url,
    secret: requireEnv("SHOPIFY_CLIENT_SECRET"),
  });
}

