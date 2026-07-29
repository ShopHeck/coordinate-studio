import { z } from "zod";

import { shopifyShopDomainSchema } from "@/lib/domain/storefront/product";

const encoder = new TextEncoder();

const oauthStatePayloadSchema = z.object({
  tenantId: z.string().uuid(),
  userId: z.string().uuid(),
  shopDomain: shopifyShopDomainSchema,
  nonce: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.number().int().positive(),
}).strict();

export type ShopifyOAuthStatePayload = z.infer<typeof oauthStatePayloadSchema>;

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function stringToBase64Url(value: string) {
  return bytesToBase64Url(encoder.encode(value));
}

function base64UrlToString(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
}

async function signature(value: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return bytesToBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

function constantTimeEqual(left: string, right: string) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

export async function createShopifyOAuthState(payload: ShopifyOAuthStatePayload, secret: string) {
  const encoded = stringToBase64Url(JSON.stringify(oauthStatePayloadSchema.parse(payload)));
  return `${encoded}.${await signature(encoded, secret)}`;
}

export async function verifyShopifyOAuthState(state: string, secret: string, now = Date.now()) {
  const [encoded, providedSignature, ...rest] = state.split(".");
  if (!encoded || !providedSignature || rest.length > 0) return null;
  if (!constantTimeEqual(await signature(encoded, secret), providedSignature)) return null;
  try {
    const payload = oauthStatePayloadSchema.parse(JSON.parse(base64UrlToString(encoded)));
    return payload.expiresAt > now ? payload : null;
  } catch {
    return null;
  }
}

export function newShopifyOAuthNonce() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
