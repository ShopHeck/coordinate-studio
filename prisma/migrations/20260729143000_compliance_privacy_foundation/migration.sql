CREATE TYPE "PrivacyRequestTopic" AS ENUM (
  'CUSTOMERS_DATA_REQUEST',
  'CUSTOMERS_REDACT',
  'SHOP_REDACT'
);

CREATE TYPE "PrivacyRequestStatus" AS ENUM (
  'RECEIVED',
  'REVIEW_REQUIRED',
  'COMPLETED',
  'LEGAL_HOLD',
  'FAILED'
);

CREATE TYPE "PrivacyRequestDisposition" AS ENUM (
  'NO_MATCHING_DATA',
  'MERCHANT_EXPORT_REQUIRED',
  'MERCHANT_EXPORT_DELIVERED',
  'REDACTED',
  'SHOP_ERASURE_IN_PROGRESS',
  'SHOP_REDACTED',
  'LEGAL_RETENTION_REVIEW',
  'FAILED'
);

CREATE TABLE "PrivacyRequest" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "storefrontConnectionId" UUID NOT NULL,
  "webhookEventId" UUID NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'shopify',
  "topic" "PrivacyRequestTopic" NOT NULL,
  "status" "PrivacyRequestStatus" NOT NULL DEFAULT 'RECEIVED',
  "disposition" "PrivacyRequestDisposition",
  "providerRequestId" TEXT,
  "subjectReferenceHash" VARCHAR(64) NOT NULL,
  "resourceReferenceHashes" TEXT[] NOT NULL,
  "requestedResourceCount" INTEGER NOT NULL DEFAULT 0,
  "matchedOrderCount" INTEGER NOT NULL DEFAULT 0,
  "redactedRecordCount" INTEGER NOT NULL DEFAULT 0,
  "version" INTEGER NOT NULL DEFAULT 1,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "reviewAt" TIMESTAMP(3),
  "lastReviewedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "legalHoldReason" TEXT,
  "evidence" JSONB NOT NULL,
  "errorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PrivacyRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PrivacyRequest_counts_nonnegative" CHECK (
    "requestedResourceCount" >= 0
    AND "matchedOrderCount" >= 0
    AND "redactedRecordCount" >= 0
  ),
  CONSTRAINT "PrivacyRequest_version_positive" CHECK ("version" > 0),
  CONSTRAINT "PrivacyRequest_subject_hash_check" CHECK (
    "subjectReferenceHash" ~ '^[a-f0-9]{64}$'
  ),
  CONSTRAINT "PrivacyRequest_terminal_state_check" CHECK (
    (
      "status" IN ('RECEIVED', 'REVIEW_REQUIRED')
      AND "completedAt" IS NULL
      AND "errorCode" IS NULL
    )
    OR (
      "status" = 'COMPLETED'
      AND "completedAt" IS NOT NULL
      AND "disposition" IS NOT NULL
      AND "errorCode" IS NULL
    )
    OR (
      "status" = 'LEGAL_HOLD'
      AND "completedAt" IS NULL
      AND "disposition" = 'LEGAL_RETENTION_REVIEW'
      AND "legalHoldReason" IS NOT NULL
      AND "reviewAt" IS NOT NULL
      AND "errorCode" IS NULL
    )
    OR (
      "status" = 'FAILED'
      AND "completedAt" IS NULL
      AND "disposition" = 'FAILED'
      AND "errorCode" IS NOT NULL
    )
  )
);

CREATE UNIQUE INDEX "PrivacyRequest_webhookEventId_key"
  ON "PrivacyRequest"("webhookEventId");
CREATE INDEX "PrivacyRequest_tenantId_status_dueAt_idx"
  ON "PrivacyRequest"("tenantId", "status", "dueAt");
CREATE INDEX "PrivacyRequest_storefrontConnectionId_createdAt_idx"
  ON "PrivacyRequest"("storefrontConnectionId", "createdAt");
CREATE INDEX "PrivacyRequest_subjectReferenceHash_createdAt_idx"
  ON "PrivacyRequest"("subjectReferenceHash", "createdAt");

ALTER TABLE "PrivacyRequest"
  ADD CONSTRAINT "PrivacyRequest_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "PrivacyRequest_storefrontConnectionId_fkey"
  FOREIGN KEY ("storefrontConnectionId") REFERENCES "StorefrontConnection"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "PrivacyRequest_webhookEventId_fkey"
  FOREIGN KEY ("webhookEventId") REFERENCES "WebhookEvent"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivacyRequest" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "PrivacyRequest" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE "PrivacyRequest" FROM authenticated';
  END IF;
END
$$;
