const shopifyScopePattern = /^[a-z][a-z0-9_]*$/;

export const REQUIRED_SHOPIFY_SCOPES = [
  "read_products",
  "read_orders",
  "write_app_proxy",
] as const;

export function normalizeShopifyScopes(configuredScopes: string) {
  const requested = configuredScopes
    .split(",")
    .map((scope) => scope.trim())
    .filter((scope) => shopifyScopePattern.test(scope));

  return [...new Set([...REQUIRED_SHOPIFY_SCOPES, ...requested])];
}
