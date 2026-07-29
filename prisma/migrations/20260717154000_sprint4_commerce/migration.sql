DROP INDEX "Order_guestAccessTokenHash_key";

ALTER TABLE "Cart"
  ADD COLUMN "checkoutStartedAt" TIMESTAMP(3),
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "Order"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "Payment"
  ADD COLUMN "checkoutIdempotencyKey" TEXT,
  ADD COLUMN "checkoutUrl" TEXT,
  ADD COLUMN "expiresAt" TIMESTAMP(3),
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX "Order_guestAccessTokenHash_createdAt_idx"
  ON "Order"("guestAccessTokenHash", "createdAt");

CREATE UNIQUE INDEX "Payment_checkoutIdempotencyKey_key"
  ON "Payment"("checkoutIdempotencyKey");

ALTER TABLE "Cart"
  ADD CONSTRAINT "Cart_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "Cart_checkout_state_check" CHECK (
    ("status" = 'CHECKOUT_PENDING' AND "checkoutStartedAt" IS NOT NULL)
    OR
    ("status" <> 'CHECKOUT_PENDING' AND "checkoutStartedAt" IS NULL)
  );

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_version_positive" CHECK ("version" > 0);

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "Payment_checkout_url_requires_session" CHECK (
    "checkoutUrl" IS NULL OR "providerSessionId" IS NOT NULL
  );

-- Coordinate Studio never queries business tables through the Supabase Data API.
-- RLS with no public policies fails closed for anon/authenticated roles while the
-- trusted Prisma connection remains the only application data boundary.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TenantMembership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StoreLocation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductVariant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Material" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductMockup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EngravingArea" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesignTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TemplateProduct" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesignProject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GuestSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesignElement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SavedLocation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Cart" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CartItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Order" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductionJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductionFile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MachineProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MaterialPreset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InventoryItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KioskSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FeatureFlag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebhookEvent" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM authenticated';
  END IF;
END
$$;
