WITH target AS (
  SELECT
    event.id,
    event."tenantId",
    event.status,
    event."attemptCount",
    event."deliveredAt"
  FROM "ShopifyUsageEvent" AS event
  INNER JOIN "StorefrontConnection" AS connection
    ON connection.id = event."storefrontConnectionId"
  WHERE connection."shopDomain" = 'coordinate-studio-review.myshopify.com'
    AND event."meterHandle" = 'production_ready_export'
    AND event."occurredAt" >= TIMESTAMP '2026-08-05 15:00:00'
    AND event."occurredAt" < TIMESTAMP '2026-08-05 15:18:00'
    AND event.status IN ('RETRY_WAIT', 'DELIVERED')
), updated AS (
  UPDATE "ShopifyUsageEvent" AS event
  SET
    status = 'VOIDED',
    "deliveredAt" = NULL,
    "providerEventId" = NULL,
    "lastErrorCode" = 'SHOPIFY_BILLING_PERIOD_CLOSED',
    "updatedAt" = CURRENT_TIMESTAMP
  FROM target
  WHERE event.id = target.id
  RETURNING
    event.id,
    event."tenantId",
    target.status AS "previousStatus",
    target."attemptCount",
    (target."deliveredAt" IS NOT NULL) AS "externalReceiptAccepted"
)
INSERT INTO "AuditLog" (
  id,
  "tenantId",
  action,
  "entityType",
  "entityId",
  metadata,
  "createdAt"
)
SELECT
  gen_random_uuid(),
  updated."tenantId",
  'SHOPIFY_USAGE_EVENT_VOIDED',
  'ShopifyUsageEvent',
  updated.id::text,
  jsonb_build_object(
    'meterHandle', 'production_ready_export',
    'previousStatus', updated."previousStatus",
    'previousAttemptCount', updated."attemptCount",
    'externalReceiptAccepted', updated."externalReceiptAccepted",
    'billingResultCode', 'PERIOD_CLOSED',
    'reason', 'TRIAL_HAS_NO_CURRENT_BILLING_CYCLE'
  ),
  CURRENT_TIMESTAMP
FROM updated;
