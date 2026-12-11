import { z } from "zod";

import { shopifyShopDomainSchema } from "@/lib/domain/storefront/product";

const encoder = new TextEncoder();

const headerSchema = z.object({
  alg: z.literal("HS256"),
  typ: z.literal("JWT"),
}).passthrough();

const payloadSchema = z.object({
  iss: z.string().url(),
  dest: z.string().url(),
  aud: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  sub: z.string().min(1).max(128),
  exp: z.number().int().positive(),
  nbf: z.number().int().nonnegative(),
  iat: z.number().int().nonnegative(),
  jti: z.string().min(1).max(255).optional(),
  sid: z.string().min(1).max(255).optional(),
}).passthrough();

export type ShopifySessionContext = {
  shopDomain: string;
  externalUserId: string;
  expiresAt: Date;
  issuedAt: Date;
  claims: z.infer<typeof payloadSchema>;
};

export class ShopifySessionTokenError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_SESSION_TOKEN_MISSING"
    | "SHOPIFY_SESSION_TOKEN_INVALID"
    | "SHOPIFY_SESSION_TOKEN_EXPIRED",
    // Fixed, server-only diagnostic labels; never include a token or claim value.
    public readonly reason:
      | "FORMAT"
      | "HEADER"
      | "CLAIMS"
      | "SIGNATURE"
      | "AUDIENCE"
      | "DESTINATION"
      | "ISSUER"
      | "EXPIRED"
      | "NOT_YET_VALID"
      | "LIFETIME" = "FORMAT") {
    super(code);
  }
}

function decodeBase64UrlBytes(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID");
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  try {
    const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID");
  }
}

function decodeBase64UrlJson(value: string): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64UrlBytes(value))) as unknown;
  } catch (error) {
    if (error instanceof ShopifySessionTokenError) throw error;
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID");
  }
}

function constantTimeBytesEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function expectedSignature(value: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

function shopFromDestination(destination: string) {
  const url = new URL(destination);
  if (
    url.protocol !== "https:"
    || url.username
    || url.password
    || url.port
    || (url.pathname !== "/" && url.pathname !== "")
    || url.search
    || url.hash
  ) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "DESTINATION");
  }
  const parsed = shopifyShopDomainSchema.safeParse(url.hostname.toLowerCase());
  if (!parsed.success) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "DESTINATION");
  return parsed.data;
}

export function extractShopifyBearerToken(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(authorization);
  if (!match) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_MISSING");
  return match[1];
}

export async function verifyShopifySessionToken(input: {
  token: string;
  clientId: string;
  clientSecret: string;
  now?: Date;
  clockToleranceSeconds?: number;
}): Promise<ShopifySessionContext> {
  const [encodedHeader, encodedPayload, encodedSignature, ...rest] = input.token.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature || rest.length > 0) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID");
  }

  const header = headerSchema.safeParse(decodeBase64UrlJson(encodedHeader));
  const payload = payloadSchema.safeParse(decodeBase64UrlJson(encodedPayload));
  if (!header.success) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "HEADER");
  if (!payload.success) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "CLAIMS");

  const expected = await expectedSignature(`${encodedHeader}.${encodedPayload}`, input.clientSecret);
  const provided = decodeBase64UrlBytes(encodedSignature);
  if (!constantTimeBytesEqual(expected, provided)) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "SIGNATURE");

  const audiences = Array.isArray(payload.data.aud) ? payload.data.aud : [payload.data.aud];
  if (!audiences.includes(input.clientId)) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "AUDIENCE");

  const shopDomain = shopFromDestination(payload.data.dest);
  const issuer = new URL(payload.data.iss);
  if (
    issuer.protocol !== "https:"
    || issuer.hostname.toLowerCase() !== shopDomain
    || issuer.port
    || issuer.search
    || issuer.hash
    || issuer.pathname.replace(/\/$/, "") !== "/admin"
  ) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "ISSUER");
  }

  const nowSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const tolerance = input.clockToleranceSeconds ?? 5;
  if (payload.data.exp <= nowSeconds - tolerance) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_EXPIRED", "EXPIRED");
  }
  if (payload.data.nbf > nowSeconds + tolerance || payload.data.iat > nowSeconds + tolerance) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "NOT_YET_VALID");
  }
  if (payload.data.exp <= payload.data.iat || payload.data.exp - payload.data.iat > 120) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "LIFETIME");
  }

  return {
    shopDomain,
    externalUserId: payload.data.sub,
    issuedAt: new Date(payload.data.iat * 1000),
    expiresAt: new Date(payload.data.exp * 1000),
    claims: payload.data,
  };
}

const buyerPayloadSchema = z.object({
  dest: z.string().min(1).max(255),
  aud: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  exp: z.number().int().positive(),
  nbf: z.number().int().nonnegative(),
  iat: z.number().int().nonnegative(),
  jti: z.string().min(1).max(255).optional(),
  sub: z.string().min(1).max(128).optional(),
}).passthrough();

export type ShopifyBuyerSessionContext = {
  shopDomain: string;
  expiresAt: Date;
};

function shopFromBuyerDestination(destination: string) {
  // Checkout and customer-account tokens carry a bare shop domain; accept the
  // https URL form too, but nothing with a path, port, credentials, or query.
  const candidate = destination.includes("://") ? destination : `https://${destination}`;
  return shopFromDestination(candidate);
}

/**
 * Verifies a checkout / customer-account UI extension session token. These
 * tokens identify only the shop (and optionally a customer); they never carry
 * staff or tenant authority, so callers must treat them as shop-scoped buyer
 * context only.
 */
export async function verifyShopifyBuyerSessionToken(input: {
  token: string;
  clientId: string;
  clientSecret: string;
  now?: Date;
  clockToleranceSeconds?: number;
}): Promise<ShopifyBuyerSessionContext> {
  const [encodedHeader, encodedPayload, encodedSignature, ...rest] = input.token.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature || rest.length > 0) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID");
  }
  const header = headerSchema.safeParse(decodeBase64UrlJson(encodedHeader));
  const payload = buyerPayloadSchema.safeParse(decodeBase64UrlJson(encodedPayload));
  if (!header.success) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "HEADER");
  if (!payload.success) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "CLAIMS");

  const expected = await expectedSignature(`${encodedHeader}.${encodedPayload}`, input.clientSecret);
  const provided = decodeBase64UrlBytes(encodedSignature);
  if (!constantTimeBytesEqual(expected, provided)) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "SIGNATURE");

  const audiences = Array.isArray(payload.data.aud) ? payload.data.aud : [payload.data.aud];
  if (!audiences.includes(input.clientId)) throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "AUDIENCE");

  const shopDomain = shopFromBuyerDestination(payload.data.dest);
  const nowSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const tolerance = input.clockToleranceSeconds ?? 5;
  if (payload.data.exp <= nowSeconds - tolerance) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_EXPIRED", "EXPIRED");
  }
  if (payload.data.nbf > nowSeconds + tolerance || payload.data.iat > nowSeconds + tolerance) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "NOT_YET_VALID");
  }
  // Buyer tokens are documented at five minutes; allow a small margin only.
  if (payload.data.exp <= payload.data.iat || payload.data.exp - payload.data.iat > 360) {
    throw new ShopifySessionTokenError("SHOPIFY_SESSION_TOKEN_INVALID", "LIFETIME");
  }
  return { shopDomain, expiresAt: new Date(payload.data.exp * 1000) };
}
