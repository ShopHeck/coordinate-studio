import "server-only";

import { z } from "zod";

import { getServerEnv, requireEnv } from "@/lib/config/env";
import {
  normalizedStorefrontProductSchema,
  shopifyProductIdSchema,
  shopifyShopDomainSchema,
  type NormalizedStorefrontProduct,
} from "@/lib/domain/storefront/product";
import {
  normalizeShopifyMediaNodes,
  shopifyImageSchema,
  shopifyMediaNodeSchema,
} from "@/lib/domain/storefront/media";
import {
  normalizeShopifyPaidOrder,
  type NormalizedShopifyPaidOrder,
} from "@/lib/domain/storefront/shopify-order";
import { normalizeShopifyScopes } from "@/lib/domain/storefront/shopify-scopes";
import { shopifyInboundClientSecrets } from "@/lib/security/shopify-client-secrets";

const encoder = new TextEncoder();

export class ShopifyProviderError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_NOT_CONFIGURED"
    | "SHOPIFY_INVALID_SHOP"
    | "SHOPIFY_INVALID_OAUTH_HMAC"
    | "SHOPIFY_INVALID_WEBHOOK_HMAC"
    | "SHOPIFY_TOKEN_EXCHANGE_FAILED"
    | "SHOPIFY_TOKEN_REFRESH_FAILED"
    | "SHOPIFY_REQUIRED_SCOPE_MISSING"
    | "SHOPIFY_API_UNAVAILABLE"
    | "SHOPIFY_API_REJECTED"
    | "SHOPIFY_RESPONSE_INVALID") {
    super(code);
  }
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function hmac(message: string, encoding: "hex" | "base64", secret = requireEnv("SHOPIFY_CLIENT_SECRET")) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
  return encoding === "hex" ? bytesToHex(signature) : bytesToBase64(signature);
}

function constantTimeEqual(left: string, right: string) {
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  if (leftBytes.length !== rightBytes.length) return false;
  let difference = 0;
  for (let index = 0; index < leftBytes.length; index += 1) difference |= leftBytes[index] ^ rightBytes[index];
  return difference === 0;
}

export function shopifyConfigured() {
  const env = getServerEnv();
  return Boolean(env.SHOPIFY_CLIENT_ID && env.SHOPIFY_CLIENT_SECRET && env.STOREFRONT_CREDENTIAL_ENCRYPTION_KEY && env.NEXT_PUBLIC_APP_URL);
}

export function shopifyScopes() {
  return normalizeShopifyScopes(getServerEnv().SHOPIFY_SCOPES);
}

export function buildShopifyAuthorizationUrl(shopDomain: string, state: string) {
  if (!shopifyConfigured()) throw new ShopifyProviderError("SHOPIFY_NOT_CONFIGURED");
  const shop = shopifyShopDomainSchema.safeParse(shopDomain);
  if (!shop.success) throw new ShopifyProviderError("SHOPIFY_INVALID_SHOP");
  const redirectUri = new URL("/api/v1/storefront/shopify/callback", requireEnv("NEXT_PUBLIC_APP_URL"));
  const url = new URL(`https://${shop.data}/admin/oauth/authorize`);
  url.searchParams.set("client_id", requireEnv("SHOPIFY_CLIENT_ID"));
  url.searchParams.set("redirect_uri", redirectUri.toString());
  url.searchParams.set("scope", shopifyScopes().join(","));
  url.searchParams.set("state", state);
  return url.toString();
}

export async function verifyShopifyOAuthQuery(params: URLSearchParams) {
  const provided = params.get("hmac") ?? "";
  const message = [...params.entries()]
    .filter(([key]) => key !== "hmac" && key !== "signature")
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return Boolean(provided) && constantTimeEqual(await hmac(message, "hex"), provided);
}

export async function verifyShopifyWebhook(payload: string, provided: string | null) {
  if (!provided) return false;
  for (const secret of shopifyInboundClientSecrets()) {
    if (constantTimeEqual(await hmac(payload, "base64", secret), provided)) return true;
  }
  return false;
}

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  scope: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().min(1),
  refresh_token_expires_in: z.number().int().positive(),
}).passthrough();

const onlineTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  scope: z.string(),
  expires_in: z.number().int().positive(),
  associated_user: z.object({
    id: z.union([z.string().min(1), z.number().int().positive()]).transform(String),
    first_name: z.string(),
    last_name: z.string(),
    email: z.string(),
    email_verified: z.boolean(),
    account_owner: z.boolean(),
    locale: z.string(),
    collaborator: z.boolean(),
  }).passthrough(),
}).passthrough();

export type ShopifyTokenSet = {
  accessToken: string;
  refreshToken: string;
  scopes: string[];
  expiresAt: Date;
  refreshTokenExpiresAt: Date;
};

async function tokenRequest(shopDomain: string, body: URLSearchParams, failureCode: "SHOPIFY_TOKEN_EXCHANGE_FAILED" | "SHOPIFY_TOKEN_REFRESH_FAILED") {
  const response = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response?.ok) throw new ShopifyProviderError(failureCode);
  const parsed = tokenResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  const grantedScopes = parsed.data.scope.split(",").map((scope) => scope.trim()).filter(Boolean);
  if (shopifyScopes().some((requiredScope) => !grantedScopes.includes(requiredScope))) {
    throw new ShopifyProviderError("SHOPIFY_REQUIRED_SCOPE_MISSING");
  }
  const now = Date.now();
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token,
    scopes: grantedScopes,
    expiresAt: new Date(now + parsed.data.expires_in * 1000),
    refreshTokenExpiresAt: new Date(now + parsed.data.refresh_token_expires_in * 1000),
  } satisfies ShopifyTokenSet;
}

export function exchangeShopifyAuthorizationCode(shopDomain: string, code: string) {
  return tokenRequest(shopDomain, new URLSearchParams({
    client_id: requireEnv("SHOPIFY_CLIENT_ID"),
    client_secret: requireEnv("SHOPIFY_CLIENT_SECRET"),
    code,
    expiring: "1",
  }), "SHOPIFY_TOKEN_EXCHANGE_FAILED");
}

export function exchangeShopifySessionToken(shopDomain: string, sessionToken: string) {
  return tokenRequest(shopDomain, new URLSearchParams({
    client_id: requireEnv("SHOPIFY_CLIENT_ID"),
    client_secret: requireEnv("SHOPIFY_CLIENT_SECRET"),
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: sessionToken,
    subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
    requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
    expiring: "1",
  }), "SHOPIFY_TOKEN_EXCHANGE_FAILED");
}

export async function exchangeShopifySessionUser(shopDomain: string, sessionToken: string) {
  const response = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: requireEnv("SHOPIFY_CLIENT_ID"),
      client_secret: requireEnv("SHOPIFY_CLIENT_SECRET"),
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      subject_token: sessionToken,
      subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
      requested_token_type: "urn:shopify:params:oauth:token-type:online-access-token",
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response?.ok) throw new ShopifyProviderError("SHOPIFY_TOKEN_EXCHANGE_FAILED");
  const parsed = onlineTokenResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  return parsed.data.associated_user;
}

export function refreshShopifyAccessToken(shopDomain: string, refreshToken: string) {
  return tokenRequest(shopDomain, new URLSearchParams({
    client_id: requireEnv("SHOPIFY_CLIENT_ID"),
    client_secret: requireEnv("SHOPIFY_CLIENT_SECRET"),
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  }), "SHOPIFY_TOKEN_REFRESH_FAILED");
}

const rawProductSchema = z.object({
  id: shopifyProductIdSchema,
  title: z.string(), handle: z.string(), description: z.string(), status: z.enum(["ACTIVE", "ARCHIVED", "DRAFT"]),
  vendor: z.string(), productType: z.string(), updatedAt: z.string().datetime(),
  media: z.object({ nodes: z.array(shopifyMediaNodeSchema) }),
  variants: z.object({ nodes: z.array(z.object({
    id: z.string(), title: z.string(), sku: z.string().nullable(), price: z.string(), compareAtPrice: z.string().nullable(),
    updatedAt: z.string().datetime(), selectedOptions: z.array(z.object({ name: z.string(), value: z.string() })), image: shopifyImageSchema.nullable(),
  })) }),
});

const productsResponseSchema = z.object({
  data: z.object({
    shop: z.object({ id: z.string(), name: z.string(), currencyCode: z.string().length(3) }),
    products: z.object({ nodes: z.array(rawProductSchema), pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }) }).optional(),
    nodes: z.array(rawProductSchema.nullable()).optional(),
  }),
  errors: z.array(z.object({ message: z.string() })).optional(),
});

const shopifyPaidOrderResponseSchema = z.object({
  data: z.object({
    order: z.object({
      id: z.string().regex(/^gid:\/\/shopify\/Order\/\d+$/),
      name: z.string().trim().min(1).max(100),
      currencyCode: z.string().length(3),
      currentSubtotalPriceSet: z.object({
        shopMoney: z.object({ amount: z.string(), currencyCode: z.string().length(3) }),
      }),
      currentTotalPriceSet: z.object({
        shopMoney: z.object({ amount: z.string(), currencyCode: z.string().length(3) }),
      }),
      displayFinancialStatus: z.string().trim().min(1).max(40),
      processedAt: z.string().datetime().nullable(),
      lineItems: z.object({
        nodes: z.array(z.object({
          id: z.string().regex(/^gid:\/\/shopify\/LineItem\/\d+$/),
          product: z.object({ id: z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/) }).nullable(),
          variant: z.object({ id: z.string().regex(/^gid:\/\/shopify\/ProductVariant\/\d+$/) }).nullable(),
          quantity: z.number().int().positive().max(10_000),
          originalUnitPriceSet: z.object({
            shopMoney: z.object({ amount: z.string(), currencyCode: z.string().length(3) }),
          }),
          customAttributes: z.array(z.object({
            key: z.string().max(255),
            value: z.string().nullable(),
          })),
        })).max(500),
      }),
    }).nullable(),
  }),
  errors: z.array(z.object({ message: z.string() })).optional(),
});

const PRODUCT_FRAGMENT = `
  fragment CoordinateStudioProduct on Product {
    id title handle description status vendor productType updatedAt
    media(first: 20) { nodes { ... on MediaImage { id image { id url altText width height } } } }
    variants(first: 100) { nodes { id title sku price compareAtPrice updatedAt selectedOptions { name value } image { id url altText width height } } }
  }
`;

function normalizeRawProduct(raw: z.infer<typeof rawProductSchema>): NormalizedStorefrontProduct {
  const images = normalizeShopifyMediaNodes(raw.media.nodes);
  return normalizedStorefrontProductSchema.parse({
    id: raw.id, title: raw.title, handle: raw.handle, description: raw.description, status: raw.status,
    vendor: raw.vendor, productType: raw.productType, updatedAt: raw.updatedAt, images,
    variants: raw.variants.nodes.map((variant) => ({
      id: variant.id, title: variant.title, sku: variant.sku ?? "", price: variant.price,
      compareAtPrice: variant.compareAtPrice, selectedOptions: variant.selectedOptions, image: variant.image,
      updatedAt: variant.updatedAt,
    })),
  });
}

async function graphql(shopDomain: string, accessToken: string, query: string, variables: Record<string, unknown>) {
  const response = await fetch(`https://${shopDomain}/admin/api/${getServerEnv().SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json", "x-shopify-access-token": accessToken },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!response) throw new ShopifyProviderError("SHOPIFY_API_UNAVAILABLE");
  if (!response.ok) throw new ShopifyProviderError(response.status === 401 || response.status === 403 ? "SHOPIFY_API_REJECTED" : "SHOPIFY_API_UNAVAILABLE");
  const parsed = productsResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    console.error("shopify_graphql.response_invalid", {
      issues: parsed.error.issues.slice(0, 8).map((issue) => ({
        code: issue.code,
        path: issue.path.join("."),
      })),
    });
    throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  }
  if (parsed.data.errors?.length) {
    console.error("shopify_graphql.query_rejected", {
      errors: parsed.data.errors.slice(0, 4).map((error) => error.message.slice(0, 240)),
    });
    throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  }
  return parsed.data.data;
}

function numericShopifyId(gid: string) {
  const id = gid.split("/").at(-1);
  if (!id || !/^\d+$/.test(id)) throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  return id;
}

export async function getShopifyPaidOrder(input: {
  shopDomain: string;
  accessToken: string;
  orderId: string;
}): Promise<NormalizedShopifyPaidOrder> {
  const orderId = z.string().regex(/^gid:\/\/shopify\/Order\/\d+$/).parse(input.orderId);
  const response = await fetch(`https://${input.shopDomain}/admin/api/${getServerEnv().SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-shopify-access-token": input.accessToken,
    },
    body: JSON.stringify({
      query: `
        query CoordinateStudioPaidOrderRecovery($id: ID!) {
          order(id: $id) {
            id
            name
            currencyCode
            currentSubtotalPriceSet { shopMoney { amount currencyCode } }
            currentTotalPriceSet { shopMoney { amount currencyCode } }
            displayFinancialStatus
            processedAt
            lineItems(first: 100) {
              nodes {
                id
                product { id }
                variant { id }
                quantity
                originalUnitPriceSet { shopMoney { amount currencyCode } }
                customAttributes { key value }
              }
            }
          }
        }
      `,
      variables: { id: orderId },
    }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!response) throw new ShopifyProviderError("SHOPIFY_API_UNAVAILABLE");
  if (!response.ok) {
    throw new ShopifyProviderError(
      response.status === 401 || response.status === 403
        ? "SHOPIFY_API_REJECTED"
        : "SHOPIFY_API_UNAVAILABLE",
    );
  }
  const parsed = shopifyPaidOrderResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success || parsed.data.errors?.length || !parsed.data.data.order) {
    throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  }
  const order = parsed.data.data.order;
  return normalizeShopifyPaidOrder({
    id: numericShopifyId(order.id),
    admin_graphql_api_id: order.id,
    name: order.name,
    currency: order.currencyCode,
    current_subtotal_price: order.currentSubtotalPriceSet.shopMoney.amount,
    current_total_price: order.currentTotalPriceSet.shopMoney.amount,
    financial_status: order.displayFinancialStatus.toLowerCase(),
    processed_at: order.processedAt,
    line_items: order.lineItems.nodes.map((line) => ({
      id: numericShopifyId(line.id),
      admin_graphql_api_id: line.id,
      product_id: line.product ? numericShopifyId(line.product.id) : null,
      variant_id: line.variant ? numericShopifyId(line.variant.id) : null,
      quantity: line.quantity,
      price: line.originalUnitPriceSet.shopMoney.amount,
      properties: line.customAttributes.map((attribute) => ({
        name: attribute.key,
        value: attribute.value,
      })),
    })),
  });
}

export async function listShopifyProducts(input: { shopDomain: string; accessToken: string; after?: string | null; search?: string }) {
  const data = await graphql(input.shopDomain, input.accessToken, `${PRODUCT_FRAGMENT}
    query CoordinateStudioProducts($after: String, $query: String) {
      shop { id name currencyCode }
      products(first: 25, after: $after, query: $query, sortKey: UPDATED_AT, reverse: true) { nodes { ...CoordinateStudioProduct } pageInfo { hasNextPage endCursor } }
    }`, { after: input.after ?? null, query: input.search || null });
  if (!data.products) throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  return { shop: data.shop, products: data.products.nodes.map(normalizeRawProduct), pageInfo: data.products.pageInfo };
}

export async function getShopifyShop(input: { shopDomain: string; accessToken: string }) {
  const data = await graphql(input.shopDomain, input.accessToken, `
    query CoordinateStudioShopIdentity {
      shop { id name currencyCode }
    }
  `, {});
  return data.shop;
}

export async function getShopifyProducts(input: { shopDomain: string; accessToken: string; productIds: string[] }) {
  input.productIds.forEach((id) => shopifyProductIdSchema.parse(id));
  const data = await graphql(input.shopDomain, input.accessToken, `${PRODUCT_FRAGMENT}
    query CoordinateStudioSelectedProducts($ids: [ID!]!) {
      shop { id name currencyCode }
      nodes(ids: $ids) { ... on Product { ...CoordinateStudioProduct } }
    }`, { ids: input.productIds });
  return { shop: data.shop, products: (data.nodes ?? []).flatMap((product) => product ? [normalizeRawProduct(product)] : []) };
}

const shopifyFeeVariantResponseSchema = z.object({
  data: z.object({
    shop: z.object({ currencyCode: z.string().length(3) }),
    productVariant: z.object({
      id: z.string().regex(/^gid:\/\/shopify\/ProductVariant\/\d+$/),
      title: z.string(),
      price: z.string().regex(/^\d+(?:\.\d+)?$/),
      product: z.object({
        id: z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/),
        title: z.string(),
        status: z.string(),
        tags: z.array(z.string()),
      }),
    }).nullable(),
  }),
  errors: z.array(z.object({ message: z.string() })).optional(),
});

/** Reads one variant of the shop for use as the personalization fee. Read-only (read_products). */
export async function getShopifyFeeVariant(input: { shopDomain: string; accessToken: string; variantId: string }) {
  const variantId = z.string().regex(/^gid:\/\/shopify\/ProductVariant\/\d{1,32}$/).parse(input.variantId);
  const response = await fetch(`https://${input.shopDomain}/admin/api/${getServerEnv().SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json", "x-shopify-access-token": input.accessToken },
    body: JSON.stringify({
      query: `
        query CoordinateStudioFeeVariant($id: ID!) {
          shop { currencyCode }
          productVariant(id: $id) { id title price product { id title status tags } }
        }
      `,
      variables: { id: variantId },
    }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!response) throw new ShopifyProviderError("SHOPIFY_API_UNAVAILABLE");
  if (!response.ok) {
    throw new ShopifyProviderError(response.status === 401 || response.status === 403 ? "SHOPIFY_API_REJECTED" : "SHOPIFY_API_UNAVAILABLE");
  }
  const parsed = shopifyFeeVariantResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success || parsed.data.errors?.length) throw new ShopifyProviderError("SHOPIFY_RESPONSE_INVALID");
  const variant = parsed.data.data.productVariant;
  if (!variant) return null;
  return {
    externalVariantId: variant.id,
    externalProductId: variant.product.id,
    variantTitle: variant.title,
    productTitle: variant.product.title,
    productStatus: variant.product.status,
    tags: variant.product.tags,
    priceAmount: variant.price,
    currency: parsed.data.data.shop.currencyCode.toUpperCase(),
  };
}
