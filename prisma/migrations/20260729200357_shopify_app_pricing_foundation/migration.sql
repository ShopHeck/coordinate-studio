CREATE TYPE "ShopifyAppSubscriptionStatus" AS ENUM (
  'NO_ACTIVE_PLAN',
  'TRIALING',
  'ACTIVE',
  'SYNC_ERROR'
);

CREATE TYPE "ShopifyUsageEventStatus" AS ENUM (
  'PENDING',
  'DELIVERED',
  'RETRY_WAIT',
  'DEAD_LETTER'
);

CREATE TABLE "ShopifyAppSubscription" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "storefrontConnectionId" UUID NOT NULL,
  "externalAppId" TEXT NOT NULL,
  "externalShopId" TEXT NOT NULL,
  "status" "ShopifyAppSubscriptionStatus" NOT NULL DEFAULT 'NO_ACTIVE_PLAN',
  "planHandle" TEXT,
  "billingPeriod" TEXT,
  "cancelAtEndOfCycle" BOOLEAN NOT NULL DEFAULT false,
  "trialEndsAt" TIMESTAMP(3),
  "currentPeriodStart" TIMESTAMP(3),
  "currentPeriodEnd" TIMESTAMP(3),
  "planItems" JSONB,
  "pendingUpdate" JSONB,
  "legacySubscriptionId" TEXT,
  "lastSyncAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastVerifiedAt" TIMESTAMP(3),
  "syncErrorCode" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShopifyAppSubscription_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShopifyAppSubscription_version_check" CHECK ("version" > 0),
  CONSTRAINT "ShopifyAppSubscription_state_check" CHECK (
    (
      "status" = 'NO_ACTIVE_PLAN'
      AND "planHandle" IS NULL
      AND "lastVerifiedAt" IS NOT NULL
      AND "syncErrorCode" IS NULL
    )
    OR (
      "status" IN ('TRIALING', 'ACTIVE')
      AND "planHandle" IS NOT NULL
      AND "lastVerifiedAt" IS NOT NULL
      AND "syncErrorCode" IS NULL
    )
    OR (
      "status" = 'SYNC_ERROR'
      AND "lastVerifiedAt" IS NULL
      AND "syncErrorCode" IS NOT NULL
    )
  )
);

CREATE TABLE "ShopifyUsageEvent" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "storefrontConnectionId" UUID NOT NULL,
  "productionFileId" UUID NOT NULL,
  "meterHandle" TEXT NOT NULL,
  "quantity" DECIMAL(18, 6) NOT NULL DEFAULT 1,
  "status" "ShopifyUsageEventStatus" NOT NULL DEFAULT 'PENDING',
  "idempotencyKey" VARCHAR(180) NOT NULL,
  "providerEventId" TEXT,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 8,
  "lastAttemptAt" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),
  "lastErrorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShopifyUsageEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShopifyUsageEvent_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "ShopifyUsageEvent_attempts_check" CHECK (
    "attemptCount" >= 0 AND "maxAttempts" > 0 AND "attemptCount" <= "maxAttempts"
  ),
  CONSTRAINT "ShopifyUsageEvent_delivery_check" CHECK (
    ("status" = 'DELIVERED' AND "deliveredAt" IS NOT NULL AND "providerEventId" IS NOT NULL)
    OR ("status" <> 'DELIVERED' AND "deliveredAt" IS NULL)
  ),
  CONSTRAINT "ShopifyUsageEvent_dead_letter_check" CHECK (
    ("status" = 'DEAD_LETTER' AND "lastErrorCode" IS NOT NULL)
    OR "status" <> 'DEAD_LETTER'
  )
);

CREATE UNIQUE INDEX "ShopifyAppSubscription_storefrontConnectionId_key"
  ON "ShopifyAppSubscription"("storefrontConnectionId");
CREATE UNIQUE INDEX "ShopifyAppSubscription_tenantId_externalAppId_externalShopId_key"
  ON "ShopifyAppSubscription"("tenantId", "externalAppId", "externalShopId");
CREATE INDEX "ShopifyAppSubscription_tenantId_status_updatedAt_idx"
  ON "ShopifyAppSubscription"("tenantId", "status", "updatedAt");
CREATE INDEX "ShopifyAppSubscription_externalAppId_externalShopId_idx"
  ON "ShopifyAppSubscription"("externalAppId", "externalShopId");

CREATE UNIQUE INDEX "ShopifyUsageEvent_idempotencyKey_key"
  ON "ShopifyUsageEvent"("idempotencyKey");
CREATE UNIQUE INDEX "ShopifyUsageEvent_providerEventId_key"
  ON "ShopifyUsageEvent"("providerEventId");
CREATE UNIQUE INDEX "ShopifyUsageEvent_productionFileId_meterHandle_key"
  ON "ShopifyUsageEvent"("productionFileId", "meterHandle");
CREATE INDEX "ShopifyUsageEvent_status_availableAt_createdAt_idx"
  ON "ShopifyUsageEvent"("status", "availableAt", "createdAt");
CREATE INDEX "ShopifyUsageEvent_tenantId_status_occurredAt_idx"
  ON "ShopifyUsageEvent"("tenantId", "status", "occurredAt");
CREATE INDEX "ShopifyUsageEvent_storefrontConnectionId_occurredAt_idx"
  ON "ShopifyUsageEvent"("storefrontConnectionId", "occurredAt");

ALTER TABLE "ShopifyAppSubscription"
  ADD CONSTRAINT "ShopifyAppSubscription_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ShopifyAppSubscription_storefrontConnectionId_fkey"
  FOREIGN KEY ("storefrontConnectionId") REFERENCES "StorefrontConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ShopifyUsageEvent"
  ADD CONSTRAINT "ShopifyUsageEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ShopifyUsageEvent_storefrontConnectionId_fkey"
  FOREIGN KEY ("storefrontConnectionId") REFERENCES "StorefrontConnection"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ShopifyUsageEvent_productionFileId_fkey"
  FOREIGN KEY ("productionFileId") REFERENCES "ProductionFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ShopifyAppSubscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShopifyUsageEvent" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'ShopifyAppSubscription',
    'ShopifyUsageEvent'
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
