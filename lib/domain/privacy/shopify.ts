import { z } from "zod";

const numericIdSchema = z.union([
  z.string().regex(/^\d{1,32}$/),
  z.number().int().positive().safe(),
]).transform(String);

export const shopifyPrivacyTopicSchema = z.enum([
  "customers/data_request",
  "customers/redact",
  "shop/redact",
]);

const customerSchema = z.object({
  id: numericIdSchema,
}).passthrough();

const basePayloadSchema = z.object({
  shop_id: numericIdSchema,
  shop_domain: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]*[.]myshopify[.]com$/),
}).passthrough();

const dataRequestSchema = basePayloadSchema.extend({
  orders_requested: z.array(numericIdSchema).max(10_000),
  customer: customerSchema,
  data_request: z.object({ id: numericIdSchema }).passthrough(),
});

const customerRedactSchema = basePayloadSchema.extend({
  customer: customerSchema,
  orders_to_redact: z.array(numericIdSchema).max(10_000),
});

const shopRedactSchema = basePayloadSchema;

export type NormalizedShopifyPrivacyRequest = {
  topic: z.infer<typeof shopifyPrivacyTopicSchema>;
  shopId: string;
  shopDomain: string;
  providerRequestId: string | null;
  subjectExternalId: string;
  externalOrderIds: string[];
};

export function parseShopifyPrivacyJson(rawBody: string) {
  const scalarSafe = rawBody.replace(
    /("(?:shop_id|id)"\s*:\s*)(\d{16,})(?=\s*[,}])/g,
    '$1"$2"',
  );
  const arraySafe = scalarSafe.replace(
    /("(?:orders_requested|orders_to_redact)"\s*:\s*\[)([^\]]*)\]/g,
    (_match, prefix: string, values: string) => {
      const safeValues = values.replace(/(?<!["\d])(\d{16,})(?!["\d])/g, '"$1"');
      return `${prefix}${safeValues}]`;
    },
  );
  return JSON.parse(arraySafe) as unknown;
}

export function normalizeShopifyPrivacyRequest(
  topicInput: string,
  payloadInput: unknown,
  options?: { trustedShopDomain?: string },
): NormalizedShopifyPrivacyRequest {
  const topic = shopifyPrivacyTopicSchema.parse(topicInput);
  const payloadWithTrustedSampleDomain = (
    options?.trustedShopDomain
    && payloadInput !== null
    && typeof payloadInput === "object"
    && !Array.isArray(payloadInput)
    && Reflect.get(payloadInput, "shop_domain") === "{shop}.myshopify.com"
  )
    ? { ...payloadInput, shop_domain: options.trustedShopDomain }
    : payloadInput;
  if (topic === "customers/data_request") {
    const payload = dataRequestSchema.parse(payloadWithTrustedSampleDomain);
    return {
      topic,
      shopId: payload.shop_id,
      shopDomain: payload.shop_domain,
      providerRequestId: payload.data_request.id,
      subjectExternalId: payload.customer.id,
      externalOrderIds: payload.orders_requested.map((id) => `gid://shopify/Order/${id}`),
    };
  }
  if (topic === "customers/redact") {
    const payload = customerRedactSchema.parse(payloadWithTrustedSampleDomain);
    return {
      topic,
      shopId: payload.shop_id,
      shopDomain: payload.shop_domain,
      providerRequestId: null,
      subjectExternalId: payload.customer.id,
      externalOrderIds: payload.orders_to_redact.map((id) => `gid://shopify/Order/${id}`),
    };
  }
  const payload = shopRedactSchema.parse(payloadWithTrustedSampleDomain);
  return {
    topic,
    shopId: payload.shop_id,
    shopDomain: payload.shop_domain,
    providerRequestId: null,
    subjectExternalId: payload.shop_id,
    externalOrderIds: [],
  };
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function privacyHash(value: string) {
  const bytes = new TextEncoder().encode(value);
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

export async function buildShopifyPrivacyReferences(
  connectionId: string,
  request: NormalizedShopifyPrivacyRequest,
) {
  return {
    subjectReferenceHash: await privacyHash(
      `shopify:${connectionId}:${request.topic}:${request.subjectExternalId}`,
    ),
    resourceReferenceHashes: await Promise.all(
      request.externalOrderIds.map((externalOrderId) => privacyHash(
        `shopify:${connectionId}:order:${externalOrderId}`,
      )),
    ),
  };
}

export function shopifyPrivacyDueAt(receivedAt: Date) {
  return new Date(receivedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
}
