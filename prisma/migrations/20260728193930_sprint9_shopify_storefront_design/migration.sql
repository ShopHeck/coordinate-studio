CREATE TYPE "StorefrontDesignSessionStatus" AS ENUM ('STARTED', 'APPROVED', 'EXPIRED');

CREATE TABLE "StorefrontDesignSession" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "productVariantId" UUID NOT NULL,
  "designProjectId" UUID,
  "externalProductId" TEXT NOT NULL,
  "externalVariantId" TEXT NOT NULL,
  "accessTokenHash" VARCHAR(64) NOT NULL,
  "designReference" VARCHAR(80),
  "status" "StorefrontDesignSessionStatus" NOT NULL DEFAULT 'STARTED',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontDesignSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontDesignSession_expiry_check" CHECK ("expiresAt" > "createdAt"),
  CONSTRAINT "StorefrontDesignSession_access_hash_check" CHECK ("accessTokenHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "StorefrontDesignSession_reference_check" CHECK (
    "designReference" IS NULL OR "designReference" ~ '^csd_[A-Za-z0-9_-]{32,72}$'
  ),
  CONSTRAINT "StorefrontDesignSession_approval_check" CHECK (
    ("status" = 'STARTED' AND "designProjectId" IS NULL AND "designReference" IS NULL AND "approvedAt" IS NULL)
    OR ("status" = 'APPROVED' AND "designProjectId" IS NOT NULL AND "designReference" IS NOT NULL AND "approvedAt" IS NOT NULL)
    OR ("status" = 'EXPIRED' AND "designReference" IS NULL AND "approvedAt" IS NULL)
  )
);

CREATE UNIQUE INDEX "StorefrontDesignSession_designProjectId_key"
ON "StorefrontDesignSession"("designProjectId");

CREATE UNIQUE INDEX "StorefrontDesignSession_accessTokenHash_key"
ON "StorefrontDesignSession"("accessTokenHash");

CREATE UNIQUE INDEX "StorefrontDesignSession_designReference_key"
ON "StorefrontDesignSession"("designReference");

CREATE INDEX "StorefrontDesignSession_tenantId_status_expiresAt_idx"
ON "StorefrontDesignSession"("tenantId", "status", "expiresAt");

CREATE INDEX "StorefrontDesignSession_connectionId_externalProductId_externalVariantId_idx"
ON "StorefrontDesignSession"("connectionId", "externalProductId", "externalVariantId");

CREATE INDEX "StorefrontDesignSession_productVariantId_status_idx"
ON "StorefrontDesignSession"("productVariantId", "status");

CREATE INDEX "StorefrontDesignSession_designReference_idx"
ON "StorefrontDesignSession"("designReference");

ALTER TABLE "StorefrontDesignSession"
ADD CONSTRAINT "StorefrontDesignSession_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorefrontDesignSession"
ADD CONSTRAINT "StorefrontDesignSession_connectionId_fkey"
FOREIGN KEY ("connectionId") REFERENCES "StorefrontConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorefrontDesignSession"
ADD CONSTRAINT "StorefrontDesignSession_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StorefrontDesignSession"
ADD CONSTRAINT "StorefrontDesignSession_productVariantId_fkey"
FOREIGN KEY ("productVariantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StorefrontDesignSession"
ADD CONSTRAINT "StorefrontDesignSession_designProjectId_fkey"
FOREIGN KEY ("designProjectId") REFERENCES "DesignProject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StorefrontDesignSession" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontDesignSession" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontDesignSession" FROM authenticated';
  END IF;
END
$$;
