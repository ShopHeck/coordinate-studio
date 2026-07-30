CREATE TABLE "RequestRateLimitBucket" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "scope" VARCHAR(80) NOT NULL,
  "subjectHash" VARCHAR(64) NOT NULL,
  "windowStart" TIMESTAMP(3) NOT NULL,
  "requestCount" INTEGER NOT NULL DEFAULT 1,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RequestRateLimitBucket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestRateLimitBucket_scope_check"
    CHECK ("scope" ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  CONSTRAINT "RequestRateLimitBucket_subject_hash_check"
    CHECK ("subjectHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "RequestRateLimitBucket_request_count_check"
    CHECK ("requestCount" > 0),
  CONSTRAINT "RequestRateLimitBucket_window_check"
    CHECK ("expiresAt" > "windowStart")
);

CREATE UNIQUE INDEX "RequestRateLimitBucket_scope_subjectHash_key"
  ON "RequestRateLimitBucket"("scope", "subjectHash");
CREATE INDEX "RequestRateLimitBucket_expiresAt_idx"
  ON "RequestRateLimitBucket"("expiresAt");

ALTER TABLE "RequestRateLimitBucket" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL PRIVILEGES ON TABLE "RequestRateLimitBucket" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL PRIVILEGES ON TABLE "RequestRateLimitBucket" FROM authenticated;
  END IF;
END
$$;
