import { getServerEnv, requireEnv } from "@/lib/config/env";

export function normalizeShopifyInboundSecrets(input: {
  current: string;
  previous?: string;
}) {
  return input.previous && input.previous !== input.current
    ? [input.current, input.previous]
    : [input.current];
}

export function shopifyInboundClientSecrets() {
  const env = getServerEnv();
  return normalizeShopifyInboundSecrets({
    current: requireEnv("SHOPIFY_CLIENT_SECRET"),
    previous: env.SHOPIFY_CLIENT_SECRET_PREVIOUS,
  });
}
