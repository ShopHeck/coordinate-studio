-- Shopify delivers webhooks by permanent shop domain, before Coordinate Studio
-- has a tenant context. One shop can therefore belong to only one tenant.
CREATE UNIQUE INDEX "StorefrontConnection_provider_shopDomain_key"
ON "StorefrontConnection"("provider", "shopDomain");
