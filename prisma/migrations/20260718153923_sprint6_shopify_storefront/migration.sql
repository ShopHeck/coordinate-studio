CREATE TYPE "StorefrontProvider" AS ENUM ('SHOPIFY');
CREATE TYPE "StorefrontConnectionStatus" AS ENUM ('ACTIVE', 'REAUTH_REQUIRED', 'DISCONNECTED', 'ERROR');
CREATE TYPE "StorefrontSyncStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'PARTIAL', 'FAILED');
CREATE TYPE "StorefrontLinkStatus" AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE "StorefrontMediaStatus" AS ENUM ('PENDING', 'READY', 'FAILED');
CREATE TYPE "ProductRenderProfileStatus" AS ENUM ('DRAFT', 'APPROVED', 'SUPERSEDED');

CREATE TABLE "StorefrontConnection" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "provider" "StorefrontProvider" NOT NULL DEFAULT 'SHOPIFY',
  "shopDomain" TEXT NOT NULL,
  "externalShopId" TEXT,
  "displayName" TEXT,
  "status" "StorefrontConnectionStatus" NOT NULL DEFAULT 'ACTIVE',
  "accessTokenCiphertext" TEXT NOT NULL,
  "refreshTokenCiphertext" TEXT,
  "tokenExpiresAt" TIMESTAMP(3),
  "refreshTokenExpiresAt" TIMESTAMP(3),
  "scopes" TEXT[] NOT NULL,
  "apiVersion" TEXT NOT NULL,
  "syncPolicy" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "lastSyncAt" TIMESTAMP(3),
  "lastWebhookAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "disconnectedAt" TIMESTAMP(3),
  CONSTRAINT "StorefrontConnection_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontConnection_version_positive" CHECK ("version" > 0),
  CONSTRAINT "StorefrontConnection_shop_domain_check" CHECK ("shopDomain" ~ '^[a-z0-9][a-z0-9-]*[.]myshopify[.]com$'),
  CONSTRAINT "StorefrontConnection_token_expiry_check" CHECK (
    ("refreshTokenCiphertext" IS NULL AND "refreshTokenExpiresAt" IS NULL)
    OR ("refreshTokenCiphertext" IS NOT NULL AND "refreshTokenExpiresAt" IS NOT NULL)
  )
);

CREATE TABLE "StorefrontProductLink" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "externalProductId" TEXT NOT NULL,
  "externalHandle" TEXT,
  "status" "StorefrontLinkStatus" NOT NULL DEFAULT 'ACTIVE',
  "externalUpdatedAt" TIMESTAMP(3),
  "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontProductLink_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StorefrontVariantLink" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "productVariantId" UUID NOT NULL,
  "externalVariantId" TEXT NOT NULL,
  "status" "StorefrontLinkStatus" NOT NULL DEFAULT 'ACTIVE',
  "externalUpdatedAt" TIMESTAMP(3),
  "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontVariantLink_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StorefrontMediaAsset" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "productVariantId" UUID,
  "externalMediaId" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "storagePath" TEXT,
  "publicUrl" TEXT,
  "checksum" TEXT,
  "contentType" TEXT,
  "widthPx" INTEGER,
  "heightPx" INTEGER,
  "altText" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" "StorefrontMediaStatus" NOT NULL DEFAULT 'PENDING',
  "errorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontMediaAsset_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontMediaAsset_version_positive" CHECK ("version" > 0),
  CONSTRAINT "StorefrontMediaAsset_dimensions_positive" CHECK (
    ("widthPx" IS NULL OR "widthPx" > 0) AND ("heightPx" IS NULL OR "heightPx" > 0)
  ),
  CONSTRAINT "StorefrontMediaAsset_ready_fields_check" CHECK (
    "status" <> 'READY' OR ("storagePath" IS NOT NULL AND "publicUrl" IS NOT NULL AND "checksum" IS NOT NULL AND "contentType" IS NOT NULL)
  )
);

CREATE TABLE "ProductRenderProfile" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "productVariantId" UUID NOT NULL,
  "storefrontMediaAssetId" UUID NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" "ProductRenderProfileStatus" NOT NULL DEFAULT 'DRAFT',
  "transform" JSONB,
  "mask" JSONB,
  "materialTreatment" JSONB,
  "calibrationNotes" TEXT,
  "approvedByUserId" UUID,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProductRenderProfile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductRenderProfile_version_positive" CHECK ("version" > 0),
  CONSTRAINT "ProductRenderProfile_approval_check" CHECK (
    ("status" = 'APPROVED' AND "approvedByUserId" IS NOT NULL AND "approvedAt" IS NOT NULL AND "transform" IS NOT NULL)
    OR ("status" <> 'APPROVED')
  )
);

CREATE TABLE "StorefrontSyncRun" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "idempotencyKey" UUID NOT NULL,
  "status" "StorefrontSyncStatus" NOT NULL DEFAULT 'QUEUED',
  "selection" JSONB NOT NULL,
  "cursor" TEXT,
  "importedCount" INTEGER NOT NULL DEFAULT 0,
  "skippedCount" INTEGER NOT NULL DEFAULT 0,
  "failedCount" INTEGER NOT NULL DEFAULT 0,
  "errors" JSONB,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontSyncRun_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontSyncRun_counts_nonnegative" CHECK ("importedCount" >= 0 AND "skippedCount" >= 0 AND "failedCount" >= 0)
);

CREATE UNIQUE INDEX "StorefrontConnection_tenantId_provider_shopDomain_key" ON "StorefrontConnection"("tenantId", "provider", "shopDomain");
CREATE INDEX "StorefrontConnection_tenantId_status_idx" ON "StorefrontConnection"("tenantId", "status");
CREATE INDEX "StorefrontConnection_provider_shopDomain_status_idx" ON "StorefrontConnection"("provider", "shopDomain", "status");

CREATE UNIQUE INDEX "StorefrontProductLink_connectionId_externalProductId_key" ON "StorefrontProductLink"("connectionId", "externalProductId");
CREATE UNIQUE INDEX "StorefrontProductLink_connectionId_productId_key" ON "StorefrontProductLink"("connectionId", "productId");
CREATE INDEX "StorefrontProductLink_tenantId_status_idx" ON "StorefrontProductLink"("tenantId", "status");
CREATE INDEX "StorefrontProductLink_productId_status_idx" ON "StorefrontProductLink"("productId", "status");

CREATE UNIQUE INDEX "StorefrontVariantLink_connectionId_externalVariantId_key" ON "StorefrontVariantLink"("connectionId", "externalVariantId");
CREATE UNIQUE INDEX "StorefrontVariantLink_connectionId_productVariantId_key" ON "StorefrontVariantLink"("connectionId", "productVariantId");
CREATE INDEX "StorefrontVariantLink_tenantId_status_idx" ON "StorefrontVariantLink"("tenantId", "status");
CREATE INDEX "StorefrontVariantLink_productVariantId_status_idx" ON "StorefrontVariantLink"("productVariantId", "status");

CREATE UNIQUE INDEX "StorefrontMediaAsset_connectionId_externalMediaId_version_key" ON "StorefrontMediaAsset"("connectionId", "externalMediaId", "version");
CREATE INDEX "StorefrontMediaAsset_tenantId_productId_status_idx" ON "StorefrontMediaAsset"("tenantId", "productId", "status");
CREATE INDEX "StorefrontMediaAsset_productVariantId_status_idx" ON "StorefrontMediaAsset"("productVariantId", "status");
CREATE INDEX "StorefrontMediaAsset_checksum_idx" ON "StorefrontMediaAsset"("checksum");

CREATE UNIQUE INDEX "ProductRenderProfile_productVariantId_version_key" ON "ProductRenderProfile"("productVariantId", "version");
CREATE INDEX "ProductRenderProfile_tenantId_status_idx" ON "ProductRenderProfile"("tenantId", "status");
CREATE INDEX "ProductRenderProfile_storefrontMediaAssetId_idx" ON "ProductRenderProfile"("storefrontMediaAssetId");
CREATE INDEX "ProductRenderProfile_approvedByUserId_approvedAt_idx" ON "ProductRenderProfile"("approvedByUserId", "approvedAt");

CREATE UNIQUE INDEX "StorefrontSyncRun_tenantId_idempotencyKey_key" ON "StorefrontSyncRun"("tenantId", "idempotencyKey");
CREATE INDEX "StorefrontSyncRun_tenantId_status_createdAt_idx" ON "StorefrontSyncRun"("tenantId", "status", "createdAt");
CREATE INDEX "StorefrontSyncRun_connectionId_createdAt_idx" ON "StorefrontSyncRun"("connectionId", "createdAt");

ALTER TABLE "StorefrontConnection" ADD CONSTRAINT "StorefrontConnection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontProductLink" ADD CONSTRAINT "StorefrontProductLink_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontProductLink" ADD CONSTRAINT "StorefrontProductLink_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "StorefrontConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontProductLink" ADD CONSTRAINT "StorefrontProductLink_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StorefrontVariantLink" ADD CONSTRAINT "StorefrontVariantLink_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontVariantLink" ADD CONSTRAINT "StorefrontVariantLink_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "StorefrontConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontVariantLink" ADD CONSTRAINT "StorefrontVariantLink_productVariantId_fkey" FOREIGN KEY ("productVariantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StorefrontMediaAsset" ADD CONSTRAINT "StorefrontMediaAsset_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontMediaAsset" ADD CONSTRAINT "StorefrontMediaAsset_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "StorefrontConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontMediaAsset" ADD CONSTRAINT "StorefrontMediaAsset_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontMediaAsset" ADD CONSTRAINT "StorefrontMediaAsset_productVariantId_fkey" FOREIGN KEY ("productVariantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProductRenderProfile" ADD CONSTRAINT "ProductRenderProfile_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductRenderProfile" ADD CONSTRAINT "ProductRenderProfile_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductRenderProfile" ADD CONSTRAINT "ProductRenderProfile_productVariantId_fkey" FOREIGN KEY ("productVariantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductRenderProfile" ADD CONSTRAINT "ProductRenderProfile_storefrontMediaAssetId_fkey" FOREIGN KEY ("storefrontMediaAssetId") REFERENCES "StorefrontMediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductRenderProfile" ADD CONSTRAINT "ProductRenderProfile_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StorefrontSyncRun" ADD CONSTRAINT "StorefrontSyncRun_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontSyncRun" ADD CONSTRAINT "StorefrontSyncRun_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "StorefrontConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorefrontConnection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StorefrontProductLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StorefrontVariantLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StorefrontMediaAsset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductRenderProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StorefrontSyncRun" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontConnection", "StorefrontProductLink", "StorefrontVariantLink", "StorefrontMediaAsset", "ProductRenderProfile", "StorefrontSyncRun" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontConnection", "StorefrontProductLink", "StorefrontVariantLink", "StorefrontMediaAsset", "ProductRenderProfile", "StorefrontSyncRun" FROM authenticated';
  END IF;
END
$$;
