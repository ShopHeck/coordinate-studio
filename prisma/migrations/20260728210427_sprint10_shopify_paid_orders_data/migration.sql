CREATE TYPE "OrderSource" AS ENUM ('DIRECT', 'SHOPIFY');
CREATE TYPE "StorefrontOrderIssueStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');
CREATE TYPE "StorefrontOrderIssueCode" AS ENUM (
  'INVALID_DESIGN_REFERENCE',
  'UNKNOWN_DESIGN_REFERENCE',
  'WRONG_SHOP',
  'DESIGN_BINDING_MISMATCH',
  'SNAPSHOT_INVALID'
);

ALTER TABLE "Order"
  ADD COLUMN "storefrontConnectionId" UUID,
  ADD COLUMN "source" "OrderSource" NOT NULL DEFAULT 'DIRECT',
  ADD COLUMN "externalOrderId" TEXT,
  ADD COLUMN "externalOrderLabel" TEXT,
  ADD COLUMN "providerSnapshot" JSONB,
  ALTER COLUMN "customerEmail" DROP NOT NULL;

ALTER TABLE "OrderItem"
  ADD COLUMN "externalLineItemId" TEXT,
  ADD COLUMN "designReference" VARCHAR(80),
  ADD COLUMN "providerSnapshot" JSONB;

CREATE TABLE "StorefrontOrderIssue" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "orderId" UUID NOT NULL,
  "externalLineItemId" TEXT NOT NULL,
  "externalProductId" TEXT,
  "externalVariantId" TEXT,
  "designReference" VARCHAR(80),
  "code" "StorefrontOrderIssueCode" NOT NULL,
  "status" "StorefrontOrderIssueStatus" NOT NULL DEFAULT 'OPEN',
  "providerSnapshot" JSONB NOT NULL,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontOrderIssue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Order_storefrontConnectionId_externalOrderId_key"
  ON "Order"("storefrontConnectionId", "externalOrderId");
CREATE INDEX "Order_tenantId_source_createdAt_idx"
  ON "Order"("tenantId", "source", "createdAt");
CREATE INDEX "Order_storefrontConnectionId_createdAt_idx"
  ON "Order"("storefrontConnectionId", "createdAt");

CREATE UNIQUE INDEX "OrderItem_orderId_externalLineItemId_key"
  ON "OrderItem"("orderId", "externalLineItemId");
CREATE INDEX "OrderItem_designReference_idx"
  ON "OrderItem"("designReference");

CREATE UNIQUE INDEX "StorefrontOrderIssue_orderId_externalLineItemId_key"
  ON "StorefrontOrderIssue"("orderId", "externalLineItemId");
CREATE INDEX "StorefrontOrderIssue_tenantId_status_createdAt_idx"
  ON "StorefrontOrderIssue"("tenantId", "status", "createdAt");
CREATE INDEX "StorefrontOrderIssue_designReference_idx"
  ON "StorefrontOrderIssue"("designReference");

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_storefrontConnectionId_fkey"
  FOREIGN KEY ("storefrontConnectionId") REFERENCES "StorefrontConnection"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Order_source_boundary_check" CHECK (
    (
      "source" = 'DIRECT'
      AND "storefrontConnectionId" IS NULL
      AND "externalOrderId" IS NULL
      AND "externalOrderLabel" IS NULL
      AND "customerEmail" IS NOT NULL
    )
    OR (
      "source" = 'SHOPIFY'
      AND "storefrontConnectionId" IS NOT NULL
      AND "externalOrderId" IS NOT NULL
      AND "externalOrderLabel" IS NOT NULL
      AND "customerEmail" IS NULL
      AND "fulfillmentMethod" = 'PROVIDER_MANAGED'
    )
  );

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_design_reference_check" CHECK (
    "designReference" IS NULL
    OR "designReference" ~ '^csd_[A-Za-z0-9_-]{32,72}$'
  );

ALTER TABLE "StorefrontOrderIssue"
  ADD CONSTRAINT "StorefrontOrderIssue_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "StorefrontOrderIssue_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "StorefrontOrderIssue_design_reference_check" CHECK (
    "designReference" IS NULL
    OR "designReference" ~ '^csd_[A-Za-z0-9_-]{1,72}$'
  ),
  ADD CONSTRAINT "StorefrontOrderIssue_status_timestamp_check" CHECK (
    ("status" = 'OPEN' AND "resolvedAt" IS NULL)
    OR ("status" IN ('RESOLVED', 'DISMISSED') AND "resolvedAt" IS NOT NULL)
  );

ALTER TABLE "StorefrontOrderIssue" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontOrderIssue" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "StorefrontOrderIssue" FROM authenticated';
  END IF;
END
$$;
