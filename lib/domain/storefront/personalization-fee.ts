import { z } from "zod";

/**
 * Personalization fee and required-personalization contract.
 *
 * The fee is an ordinary Shopify product variant the merchant creates and tags
 * `cs-personalization-fee`. Its price lives in Shopify, never in Coordinate
 * Studio or the storefront payload. The storefront adds it as a nested cart
 * line under the approved design line, and the checkout rule function
 * (`extensions/coordinate-studio-checkout-rules`) blocks checkout when it is
 * missing. Order ingest re-checks paid orders as a server-side backstop.
 */
export const SHOPIFY_PERSONALIZATION_FEE_FLAG = "shopify-personalization-fee";
export const PERSONALIZATION_FEE_TAG = "cs-personalization-fee";
export const PERSONALIZATION_REQUIRED_TAG = "cs-personalization-required";
export const DESIGN_LINE_PROPERTY = "_coordinate_studio_design";
export const FEE_LINE_PROPERTY = "_coordinate_studio_fee";
export const FEE_REQUIRED_VALUE = "required";

const variantGidSchema = z.string().regex(/^gid:\/\/shopify\/ProductVariant\/\d{1,32}$/);
const productGidSchema = z.string().regex(/^gid:\/\/shopify\/Product\/\d{1,32}$/);

export const personalizationFeeUpdateSchema = z.object({
  connectionId: z.string().uuid(),
  externalVariantId: variantGidSchema.nullable(),
}).strict();

/** Stored in FeatureFlag.config for SHOPIFY_PERSONALIZATION_FEE_FLAG. */
export const personalizationFeeConfigSchema = z.object({
  schemaVersion: z.literal(1),
  connectionId: z.string().uuid(),
  externalProductId: productGidSchema,
  externalVariantId: variantGidSchema,
  productTitle: z.string().max(255),
  variantTitle: z.string().max(255),
  priceAmount: z.string().regex(/^\d+(?:\.\d+)?$/),
  currency: z.string().length(3),
}).strict();

export type PersonalizationFeeConfig = z.infer<typeof personalizationFeeConfigSchema>;

/** Snapshot field recording the fee the shopper approved with the design. */
export const approvedPersonalizationFeeSchema = z.object({
  externalVariantId: variantGidSchema,
}).strict();

export function parsePersonalizationFeeConfig(enabled: boolean | undefined, config: unknown) {
  if (!enabled) return null;
  const parsed = personalizationFeeConfigSchema.safeParse(config);
  return parsed.success ? parsed.data : null;
}

/**
 * Lines whose approved design expected a fee that the paid order does not
 * fully contain. Fees are matched by variant across the whole order, so a
 * theme that drops the nesting still counts as paid.
 */
export function personalizationFeeShortfalls(input: {
  designLines: Array<{ externalLineItemId: string; quantity: number; feeVariantId: string | null }>;
  orderLines: Array<{ externalVariantId: string | null; quantity: number }>;
}) {
  const available = new Map<string, number>();
  for (const line of input.orderLines) {
    if (!line.externalVariantId) continue;
    available.set(line.externalVariantId, (available.get(line.externalVariantId) ?? 0) + line.quantity);
  }
  const short = new Set<string>();
  for (const line of input.designLines) {
    if (!line.feeVariantId) continue;
    const remaining = available.get(line.feeVariantId) ?? 0;
    if (remaining >= line.quantity) {
      available.set(line.feeVariantId, remaining - line.quantity);
    } else {
      available.set(line.feeVariantId, 0);
      short.add(line.externalLineItemId);
    }
  }
  return short;
}
