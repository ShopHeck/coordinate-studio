import { z } from "zod";

import { shopifyShopDomainSchema } from "@/lib/domain/storefront/product";

const SIGNATURE_PATTERN = /^[a-f0-9]{64}$/;
const encoder = new TextEncoder();

export type ShopifyAppProxyContext = {
  shopDomain: string;
  loggedInCustomerId: string | null;
  pathPrefix: string;
  timestamp: Date;
};

export class ShopifyAppProxyError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_APP_PROXY_SIGNATURE_MISSING"
    | "SHOPIFY_APP_PROXY_SIGNATURE_INVALID"
    | "SHOPIFY_APP_PROXY_REQUEST_EXPIRED"
    | "SHOPIFY_APP_PROXY_CONTEXT_INVALID") {
    super(code);
  }
}

function hexToBytes(value: string) {
  if (!SIGNATURE_PATTERN.test(value)) {
    throw new ShopifyAppProxyError("SHOPIFY_APP_PROXY_SIGNATURE_INVALID");
  }
  return Uint8Array.from(value.match(/.{2}/g) ?? [], (pair) => Number.parseInt(pair, 16));
}

function signingMessage(searchParams: URLSearchParams) {
  const grouped = new Map<string, string[]>();
  for (const [key, value] of searchParams.entries()) {
    if (key === "signature") continue;
    const values = grouped.get(key) ?? [];
    values.push(value);
    grouped.set(key, values);
  }
  return [...grouped.entries()]
    .map(([key, values]) => `${key}=${values.join(",")}`)
    .sort()
    .join("");
}

async function verifySignature(message: string, signature: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, hexToBytes(signature), encoder.encode(message));
}

export async function verifyShopifyAppProxyUrl(input: {
  url: string | URL;
  secret: string;
  now?: Date;
  maxAgeSeconds?: number;
}): Promise<ShopifyAppProxyContext> {
  const url = input.url instanceof URL ? input.url : new URL(input.url);
  const signature = url.searchParams.get("signature");
  if (!signature) throw new ShopifyAppProxyError("SHOPIFY_APP_PROXY_SIGNATURE_MISSING");
  if (!await verifySignature(signingMessage(url.searchParams), signature, input.secret)) {
    throw new ShopifyAppProxyError("SHOPIFY_APP_PROXY_SIGNATURE_INVALID");
  }

  const timestampSeconds = z.coerce.number().int().positive().safeParse(url.searchParams.get("timestamp"));
  if (!timestampSeconds.success) throw new ShopifyAppProxyError("SHOPIFY_APP_PROXY_CONTEXT_INVALID");
  const now = input.now ?? new Date();
  const maxAgeSeconds = input.maxAgeSeconds ?? 300;
  if (Math.abs(Math.floor(now.getTime() / 1000) - timestampSeconds.data) > maxAgeSeconds) {
    throw new ShopifyAppProxyError("SHOPIFY_APP_PROXY_REQUEST_EXPIRED");
  }

  const shop = shopifyShopDomainSchema.safeParse(url.searchParams.get("shop")?.toLowerCase());
  const pathPrefix = z.string().startsWith("/").max(120).safeParse(url.searchParams.get("path_prefix"));
  const customer = z.string().regex(/^\d{1,32}$/).safeParse(url.searchParams.get("logged_in_customer_id"));
  if (!shop.success || !pathPrefix.success) {
    throw new ShopifyAppProxyError("SHOPIFY_APP_PROXY_CONTEXT_INVALID");
  }
  return {
    shopDomain: shop.data,
    loggedInCustomerId: customer.success ? customer.data : null,
    pathPrefix: pathPrefix.data,
    timestamp: new Date(timestampSeconds.data * 1000),
  };
}
