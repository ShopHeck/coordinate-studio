ALTER TABLE "Order"
  ADD COLUMN "retentionPurgedAt" TIMESTAMP(3);

ALTER TABLE "Order"
  DROP CONSTRAINT "Order_source_boundary_check",
  ADD CONSTRAINT "Order_source_boundary_check" CHECK (
    (
      "source" = 'DIRECT'
      AND "storefrontConnectionId" IS NULL
      AND "externalOrderId" IS NULL
      AND "externalOrderLabel" IS NULL
      AND (
        ("retentionPurgedAt" IS NULL AND "customerEmail" IS NOT NULL)
        OR "retentionPurgedAt" IS NOT NULL
      )
    )
    OR (
      "source" = 'SHOPIFY'
      AND "storefrontConnectionId" IS NOT NULL
      AND "externalOrderId" IS NOT NULL
      AND "externalOrderLabel" IS NOT NULL
      AND "customerEmail" IS NULL
      AND "fulfillmentMethod" = 'PROVIDER_MANAGED'
    )
  ),
  ADD CONSTRAINT "Order_retention_purge_check" CHECK (
    "retentionPurgedAt" IS NULL
    OR (
      "status" = 'COMPLETED'
      AND "customerEmail" IS NULL
      AND "customerName" IS NULL
      AND "customerPhone" IS NULL
      AND "shippingAddress" IS NULL
      AND "billingAddress" IS NULL
      AND "providerSnapshot" IS NULL
      AND "guestAccessTokenHash" IS NULL
    )
  );

CREATE INDEX "Order_tenantId_retentionPurgedAt_idx"
  ON "Order"("tenantId", "retentionPurgedAt");
