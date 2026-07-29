CREATE TYPE "DurableJobType" AS ENUM (
  'PRIVACY_EXPORT',
  'STOREFRONT_MEDIA_PURGE',
  'RETENTION_GUEST_DRAFTS',
  'RETENTION_PRODUCTION_RECORDS',
  'RETENTION_PRIVACY_EVIDENCE'
);

CREATE TYPE "DurableJobStatus" AS ENUM (
  'QUEUED',
  'RUNNING',
  'RETRY_WAIT',
  'SUCCEEDED',
  'DEAD_LETTER'
);

CREATE TYPE "PrivacyArtifactStatus" AS ENUM ('READY', 'DELETED');

CREATE TABLE "DurableJob" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "privacyRequestId" UUID,
  "storefrontConnectionId" UUID,
  "type" "DurableJobType" NOT NULL,
  "status" "DurableJobStatus" NOT NULL DEFAULT 'QUEUED',
  "idempotencyKey" VARCHAR(180) NOT NULL,
  "payload" JSONB NOT NULL,
  "result" JSONB,
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 8,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseOwner" UUID,
  "leaseExpiresAt" TIMESTAMP(3),
  "lastErrorCode" TEXT,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DurableJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DurableJob_attempts_check" CHECK (
    "attemptCount" >= 0 AND "maxAttempts" > 0 AND "attemptCount" <= "maxAttempts"
  ),
  CONSTRAINT "DurableJob_lease_check" CHECK (
    ("status" = 'RUNNING' AND "leaseOwner" IS NOT NULL AND "leaseExpiresAt" IS NOT NULL AND "completedAt" IS NULL)
    OR
    ("status" IN ('QUEUED', 'RETRY_WAIT') AND "leaseOwner" IS NULL AND "leaseExpiresAt" IS NULL AND "completedAt" IS NULL)
    OR
    ("status" IN ('SUCCEEDED', 'DEAD_LETTER') AND "leaseOwner" IS NULL AND "leaseExpiresAt" IS NULL AND "completedAt" IS NOT NULL)
  ),
  CONSTRAINT "DurableJob_error_check" CHECK (
    ("status" = 'DEAD_LETTER' AND "lastErrorCode" IS NOT NULL)
    OR "status" <> 'DEAD_LETTER'
  )
);

CREATE TABLE "PrivacyArtifact" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "privacyRequestId" UUID NOT NULL,
  "status" "PrivacyArtifactStatus" NOT NULL DEFAULT 'READY',
  "storageBucket" TEXT NOT NULL DEFAULT 'privacy-exports',
  "storagePath" TEXT NOT NULL,
  "checksumSha256" VARCHAR(64) NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "PrivacyArtifact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PrivacyArtifact_checksum_check" CHECK ("checksumSha256" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "PrivacyArtifact_byte_size_check" CHECK ("byteSize" > 0),
  CONSTRAINT "PrivacyArtifact_private_bucket_check" CHECK ("storageBucket" = 'privacy-exports'),
  CONSTRAINT "PrivacyArtifact_path_check" CHECK (
    "storagePath" LIKE "tenantId"::text || '/' || "privacyRequestId"::text || '/%'
  ),
  CONSTRAINT "PrivacyArtifact_status_check" CHECK (
    ("status" = 'READY' AND "deletedAt" IS NULL)
    OR ("status" = 'DELETED' AND "deletedAt" IS NOT NULL)
  )
);

CREATE TABLE "RetainedOrderItemSummary" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "orderId" UUID NOT NULL,
  "originalOrderItemId" UUID NOT NULL,
  "productName" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPriceCents" INTEGER NOT NULL,
  "purgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RetainedOrderItemSummary_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RetainedOrderItemSummary_values_check" CHECK (
    "quantity" > 0 AND "unitPriceCents" >= 0
  )
);

CREATE TABLE "PrivacyRetentionMetric" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "completedMonth" DATE NOT NULL,
  "topic" "PrivacyRequestTopic" NOT NULL,
  "disposition" "PrivacyRequestDisposition" NOT NULL,
  "requestCount" INTEGER NOT NULL DEFAULT 0,
  "matchedOrderCount" INTEGER NOT NULL DEFAULT 0,
  "redactedRowCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PrivacyRetentionMetric_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PrivacyRetentionMetric_counts_check" CHECK (
    "requestCount" >= 0 AND "matchedOrderCount" >= 0 AND "redactedRowCount" >= 0
  )
);

CREATE UNIQUE INDEX "DurableJob_idempotencyKey_key" ON "DurableJob"("idempotencyKey");
CREATE INDEX "DurableJob_status_availableAt_createdAt_idx" ON "DurableJob"("status", "availableAt", "createdAt");
CREATE INDEX "DurableJob_tenantId_type_status_createdAt_idx" ON "DurableJob"("tenantId", "type", "status", "createdAt");
CREATE INDEX "DurableJob_privacyRequestId_createdAt_idx" ON "DurableJob"("privacyRequestId", "createdAt");
CREATE INDEX "DurableJob_storefrontConnectionId_type_createdAt_idx" ON "DurableJob"("storefrontConnectionId", "type", "createdAt");

CREATE UNIQUE INDEX "PrivacyArtifact_privacyRequestId_key" ON "PrivacyArtifact"("privacyRequestId");
CREATE UNIQUE INDEX "PrivacyArtifact_tenantId_storagePath_key" ON "PrivacyArtifact"("tenantId", "storagePath");
CREATE INDEX "PrivacyArtifact_tenantId_status_expiresAt_idx" ON "PrivacyArtifact"("tenantId", "status", "expiresAt");

CREATE UNIQUE INDEX "RetainedOrderItemSummary_originalOrderItemId_key" ON "RetainedOrderItemSummary"("originalOrderItemId");
CREATE INDEX "RetainedOrderItemSummary_tenantId_purgedAt_idx" ON "RetainedOrderItemSummary"("tenantId", "purgedAt");
CREATE INDEX "RetainedOrderItemSummary_orderId_idx" ON "RetainedOrderItemSummary"("orderId");

CREATE UNIQUE INDEX "PrivacyRetentionMetric_tenantId_completedMonth_topic_disposition_key"
  ON "PrivacyRetentionMetric"("tenantId", "completedMonth", "topic", "disposition");
CREATE INDEX "PrivacyRetentionMetric_tenantId_completedMonth_idx"
  ON "PrivacyRetentionMetric"("tenantId", "completedMonth");

ALTER TABLE "DurableJob"
  ADD CONSTRAINT "DurableJob_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "DurableJob_privacyRequestId_fkey"
  FOREIGN KEY ("privacyRequestId") REFERENCES "PrivacyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "DurableJob_storefrontConnectionId_fkey"
  FOREIGN KEY ("storefrontConnectionId") REFERENCES "StorefrontConnection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacyArtifact"
  ADD CONSTRAINT "PrivacyArtifact_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "PrivacyArtifact_privacyRequestId_fkey"
  FOREIGN KEY ("privacyRequestId") REFERENCES "PrivacyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RetainedOrderItemSummary"
  ADD CONSTRAINT "RetainedOrderItemSummary_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "RetainedOrderItemSummary_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PrivacyRetentionMetric"
  ADD CONSTRAINT "PrivacyRetentionMetric_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DurableJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrivacyArtifact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RetainedOrderItemSummary" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrivacyRetentionMetric" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'DurableJob',
    'PrivacyArtifact',
    'RetainedOrderItemSummary',
    'PrivacyRetentionMetric'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %I FROM anon', table_name);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %I FROM authenticated', table_name);
    END IF;
  END LOOP;
END
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'privacy-exports',
  'privacy-exports',
  false,
  10485760,
  ARRAY['application/json']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
