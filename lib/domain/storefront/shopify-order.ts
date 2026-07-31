import { z } from "zod";

import { moneyToMinorUnits } from "@/lib/domain/storefront/product";

const decimalMoneySchema = z.string().regex(/^\d+(?:\.\d+)?$/);
const numericIdSchema = z.union([
  z.string().regex(/^\d{1,32}$/),
  z.number().int().positive().safe(),
]).transform(String);
const designReferenceSchema = z.string().regex(/^csd_[A-Za-z0-9_-]{32,72}$/);

const orderIdentitySchema = z.object({
  id: numericIdSchema,
  admin_graphql_api_id: z.string().regex(/^gid:\/\/shopify\/Order\/\d+$/).optional(),
});

const propertySchema = z.object({
  name: z.string().max(255),
  value: z.union([z.string(), z.number(), z.boolean()]).nullable(),
}).passthrough();

const lineItemSchema = z.object({
  id: numericIdSchema,
  admin_graphql_api_id: z.string().regex(/^gid:\/\/shopify\/LineItem\/\d+$/).optional(),
  product_id: numericIdSchema.nullable(),
  variant_id: numericIdSchema.nullable(),
  quantity: z.number().int().positive().max(10_000),
  price: decimalMoneySchema,
  properties: z.array(propertySchema).nullable().optional(),
}).passthrough();

export const shopifyPaidOrderPayloadSchema = z.object({
  id: numericIdSchema,
  admin_graphql_api_id: z.string().regex(/^gid:\/\/shopify\/Order\/\d+$/).optional(),
  name: z.string().trim().min(1).max(100),
  currency: z.string().length(3).transform((value) => value.toUpperCase()),
  current_subtotal_price: decimalMoneySchema.optional(),
  subtotal_price: decimalMoneySchema.optional(),
  current_total_price: decimalMoneySchema.optional(),
  total_price: decimalMoneySchema.optional(),
  financial_status: z.string().trim().min(1).max(40),
  processed_at: z.string().datetime({ offset: true }).nullable().optional(),
  line_items: z.array(lineItemSchema).max(500),
}).passthrough().superRefine((value, context) => {
  if (!value.current_subtotal_price && !value.subtotal_price) {
    context.addIssue({ code: "custom", message: "Shopify subtotal is required." });
  }
  if (!value.current_total_price && !value.total_price) {
    context.addIssue({ code: "custom", message: "Shopify total is required." });
  }
});

export const shopifyCancelledOrderPayloadSchema = orderIdentitySchema.extend({
  name: z.string().trim().min(1).max(100).optional(),
  financial_status: z.string().trim().min(1).max(40).nullable().optional(),
  cancelled_at: z.string().datetime({ offset: true }).nullable().optional(),
}).passthrough();

const refundedLineSchema = z.object({
  line_item_id: numericIdSchema,
  quantity: z.number().int().positive().max(10_000),
}).passthrough();

export const shopifyRefundPayloadSchema = z.object({
  id: numericIdSchema,
  order_id: numericIdSchema,
  created_at: z.string().datetime({ offset: true }).nullable().optional(),
  refund_line_items: z.array(refundedLineSchema).max(500),
}).passthrough();

export type NormalizedShopifyPaidOrder = ReturnType<typeof normalizeShopifyPaidOrder>;
export type NormalizedShopifyPaidLine = NormalizedShopifyPaidOrder["lines"][number];
export type NormalizedShopifyOrderCancellation = ReturnType<typeof normalizeShopifyOrderCancellation>;
export type NormalizedShopifyRefund = ReturnType<typeof normalizeShopifyRefund>;

export function parseShopifyWebhookJson(rawBody: string) {
  const losslessIdentifiers = rawBody.replace(
    /("(?:id|order_id|line_item_id|product_id|variant_id)"\s*:\s*)(\d{16,})(?=\s*[,}])/g,
    '$1"$2"',
  );
  return JSON.parse(losslessIdentifiers) as unknown;
}

function orderGid(id: string, adminGid?: string) {
  return adminGid ?? `gid://shopify/Order/${id}`;
}

export function normalizeShopifyOrderCancellation(input: unknown) {
  const payload = shopifyCancelledOrderPayloadSchema.parse(input);
  return {
    externalOrderId: orderGid(payload.id, payload.admin_graphql_api_id),
    externalOrderLabel: payload.name ?? null,
    financialStatus: payload.financial_status?.toLowerCase() ?? null,
    cancelledAt: payload.cancelled_at ? new Date(payload.cancelled_at) : null,
  };
}

export function normalizeShopifyRefund(input: unknown) {
  const payload = shopifyRefundPayloadSchema.parse(input);
  return {
    externalRefundId: `gid://shopify/Refund/${payload.id}`,
    externalOrderId: orderGid(payload.order_id),
    createdAt: payload.created_at ? new Date(payload.created_at) : null,
    lines: payload.refund_line_items.map((line) => ({
      externalLineItemId: `gid://shopify/LineItem/${line.line_item_id}`,
      quantity: line.quantity,
    })),
  };
}

export function normalizeShopifyPaidOrder(input: unknown) {
  const payload = shopifyPaidOrderPayloadSchema.parse(input);
  const subtotal = payload.current_subtotal_price ?? payload.subtotal_price!;
  const total = payload.current_total_price ?? payload.total_price!;
  return {
    externalOrderId: payload.admin_graphql_api_id ?? `gid://shopify/Order/${payload.id}`,
    externalOrderLabel: payload.name,
    currency: payload.currency,
    subtotalCents: moneyToMinorUnits(subtotal, payload.currency),
    totalCents: moneyToMinorUnits(total, payload.currency),
    financialStatus: payload.financial_status.toLowerCase(),
    processedAt: payload.processed_at ? new Date(payload.processed_at) : null,
    lines: payload.line_items.map((line) => {
      const property = line.properties?.find((item) => item.name === "_coordinate_studio_design");
      const rawReference = property?.value == null ? null : String(property.value).trim();
      return {
        externalLineItemId: line.admin_graphql_api_id ?? `gid://shopify/LineItem/${line.id}`,
        externalProductId: line.product_id ? `gid://shopify/Product/${line.product_id}` : null,
        externalVariantId: line.variant_id ? `gid://shopify/ProductVariant/${line.variant_id}` : null,
        quantity: line.quantity,
        unitPriceCents: moneyToMinorUnits(line.price, payload.currency),
        hasDesignProperty: property !== undefined,
        designReference: rawReference,
        designReferenceValid: rawReference ? designReferenceSchema.safeParse(rawReference).success : false,
      };
    }),
  };
}
