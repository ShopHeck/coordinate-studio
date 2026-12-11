-- Shopify remains authoritative for tax, shipping, discounts, duties, and
-- checkout totals. Coordinate Studio intentionally persists only the minimal
-- subtotal and total projection needed for production reconciliation.
-- Keep exact arithmetic enforcement for first-party direct orders while
-- allowing Shopify-owned checkout adjustments on provider-managed orders.
ALTER TABLE "Order"
  DROP CONSTRAINT "Order_totals_check";

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_totals_check"
  CHECK (
    "subtotalCents" >= 0 AND "taxCents" >= 0 AND "shippingCents" >= 0
    AND "discountCents" >= 0 AND "totalCents" >= 0
    AND (
      "source" = 'SHOPIFY'::"OrderSource"
      OR "totalCents" = "subtotalCents" + "taxCents" + "shippingCents" - "discountCents"
    )
  );
