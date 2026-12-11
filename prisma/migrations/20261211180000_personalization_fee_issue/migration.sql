-- Paid designs whose approved personalization fee was not in the paid order.
ALTER TYPE "StorefrontOrderIssueCode" ADD VALUE IF NOT EXISTS 'PERSONALIZATION_FEE_MISSING';
