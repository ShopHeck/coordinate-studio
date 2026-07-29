-- Shopify session tokens identify a merchant by permanent shop domain and
-- Shopify user ID. Email is deliberately optional because it is not identity
-- authority for the embedded app.
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;

CREATE TABLE "StorefrontMerchantIdentity" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "shopDomain" TEXT NOT NULL,
  "externalUserId" TEXT NOT NULL,
  "accountOwner" BOOLEAN NOT NULL DEFAULT false,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontMerchantIdentity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontMerchantIdentity_shop_domain_check" CHECK ("shopDomain" ~ '^[a-z0-9][a-z0-9-]*[.]myshopify[.]com$'),
  CONSTRAINT "StorefrontMerchantIdentity_external_user_check" CHECK (length("externalUserId") BETWEEN 1 AND 128)
);

CREATE UNIQUE INDEX "StorefrontMerchantIdentity_shopDomain_externalUserId_key"
ON "StorefrontMerchantIdentity"("shopDomain", "externalUserId");

CREATE UNIQUE INDEX "StorefrontMerchantIdentity_shopDomain_userId_key"
ON "StorefrontMerchantIdentity"("shopDomain", "userId");

CREATE INDEX "StorefrontMerchantIdentity_tenantId_lastSeenAt_idx"
ON "StorefrontMerchantIdentity"("tenantId", "lastSeenAt");

CREATE INDEX "StorefrontMerchantIdentity_userId_lastSeenAt_idx"
ON "StorefrontMerchantIdentity"("userId", "lastSeenAt");

ALTER TABLE "StorefrontMerchantIdentity"
ADD CONSTRAINT "StorefrontMerchantIdentity_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorefrontMerchantIdentity"
ADD CONSTRAINT "StorefrontMerchantIdentity_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorefrontMerchantIdentity" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontMerchantIdentity" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontMerchantIdentity" FROM authenticated';
  END IF;
END
$$;
