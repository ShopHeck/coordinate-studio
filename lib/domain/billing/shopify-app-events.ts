import { createHash } from "node:crypto";

import { z } from "zod";

export const shopifyAppEventHandleSchema = z.string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,79}$/);

export const shopifyAppEventQuantitySchema = z.string()
  .regex(/^-?(?:[1-9]\d*)(?:\.\d{1,6})?$/)
  .refine((value) => value !== "0", "A billing-event quantity cannot be zero.");

/**
 * Shopify limits App Events idempotency keys to 64 characters. The internal
 * ledger key is intentionally more descriptive, so it is reduced to a stable,
 * non-identifying digest at the provider boundary.
 */
export function shopifyAppEventIdempotencyKey(internalKey: string) {
  const digest = createHash("sha256").update(internalKey, "utf8").digest("base64url");
  return `cs_${digest}`;
}

export function shopifyUsageRetryDelaySeconds(attemptCount: number) {
  return Math.min(15 * 60, Math.max(15, 15 * 2 ** Math.max(0, attemptCount - 1)));
}
