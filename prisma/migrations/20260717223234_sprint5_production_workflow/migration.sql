-- Sprint 5 makes the production aggregate operational. Production files are
-- immutable objects in one private Supabase Storage bucket and their database
-- records move through an explicit persistence state.
CREATE TYPE "ProductionFileStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

ALTER TABLE "ProductionJob"
  RENAME COLUMN "expectedVersion" TO "version";

ALTER TABLE "ProductionJob"
  ADD COLUMN "qcCompletedAt" TIMESTAMP(3),
  ADD COLUMN "lastTransitionAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "ProductionFile"
  ADD COLUMN "idempotencyKey" UUID,
  ADD COLUMN "status" "ProductionFileStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "storageBucket" TEXT NOT NULL DEFAULT 'production-exports',
  ADD COLUMN "storedAt" TIMESTAMP(3),
  ADD COLUMN "failedAt" TIMESTAMP(3),
  ADD COLUMN "failureCode" TEXT;

UPDATE "ProductionFile"
SET "idempotencyKey" = gen_random_uuid()
WHERE "idempotencyKey" IS NULL;

ALTER TABLE "ProductionFile"
  ALTER COLUMN "idempotencyKey" SET NOT NULL;

CREATE UNIQUE INDEX "ProductionFile_idempotencyKey_key"
  ON "ProductionFile"("idempotencyKey");

CREATE INDEX "ProductionFile_productionJobId_status_createdAt_idx"
  ON "ProductionFile"("productionJobId", "status", "createdAt");

ALTER TABLE "ProductionJob"
  ADD CONSTRAINT "ProductionJob_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ProductionJob_estimated_duration_nonnegative" CHECK ("estimatedDurationSec" >= 0),
  ADD CONSTRAINT "ProductionJob_actual_duration_nonnegative" CHECK ("actualDurationSec" IS NULL OR "actualDurationSec" >= 0),
  ADD CONSTRAINT "ProductionJob_completion_timestamp" CHECK ("status" <> 'COMPLETED' OR "completedAt" IS NOT NULL);

ALTER TABLE "ProductionFile"
  ADD CONSTRAINT "ProductionFile_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ProductionFile_size_positive" CHECK ("byteSize" > 0),
  ADD CONSTRAINT "ProductionFile_checksum_sha256" CHECK ("checksumSha256" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "ProductionFile_private_bucket" CHECK ("storageBucket" = 'production-exports'),
  ADD CONSTRAINT "ProductionFile_storage_path_safe" CHECK (
    "storagePath" <> ''
    AND "storagePath" NOT LIKE '/%'
    AND "storagePath" NOT LIKE '%..%'
  ),
  ADD CONSTRAINT "ProductionFile_state_timestamps" CHECK (
    ("status" = 'PENDING' AND "storedAt" IS NULL AND "failedAt" IS NULL)
    OR ("status" = 'READY' AND "storedAt" IS NOT NULL AND "failedAt" IS NULL)
    OR ("status" = 'FAILED' AND "storedAt" IS NULL AND "failedAt" IS NOT NULL)
  );

-- No anon/authenticated Storage policy is created. Only the trusted server
-- client may write or read these immutable production exports.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    VALUES (
      'production-exports',
      'production-exports',
      false,
      1048576,
      ARRAY['image/svg+xml']::text[]
    )
    ON CONFLICT (id) DO UPDATE
    SET
      public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
END
$$;
