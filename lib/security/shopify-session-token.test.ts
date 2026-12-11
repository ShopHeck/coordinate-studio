import { describe, expect, it } from "vitest";

import {
  extractShopifyBearerToken,
  ShopifySessionTokenError,
  verifyShopifyBuyerSessionToken,
  verifyShopifySessionToken,
} from "@/lib/security/shopify-session-token";

const encoder = new TextEncoder();
const clientId = "coordinate-studio-client";
const clientSecret = "coordinate-studio-session-token-test-secret";
const now = new Date("2026-07-18T18:00:00.000Z");

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function sign(value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(clientSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return base64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

async function token(overrides: Record<string, unknown> = {}) {
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify({
    iss: "https://memory-gifts.myshopify.com/admin",
    dest: "https://memory-gifts.myshopify.com",
    aud: clientId,
    sub: "902541635",
    exp: nowSeconds + 60,
    nbf: nowSeconds,
    iat: nowSeconds,
    jti: crypto.randomUUID(),
    sid: "merchant-session",
    ...overrides,
  })));
  return `${header}.${payload}.${await sign(`${header}.${payload}`)}`;
}

describe("Shopify session token verification", () => {
  it("derives the shop and user only from a valid signed session token", async () => {
    const verified = await verifyShopifySessionToken({ token: await token(), clientId, clientSecret, now });
    expect(verified.shopDomain).toBe("memory-gifts.myshopify.com");
    expect(verified.externalUserId).toBe("902541635");
  });

  it("rejects a signature produced by a different app secret", async () => {
    await expect(verifyShopifySessionToken({
      token: await token(),
      clientId,
      clientSecret: "wrong-shared-secret",
      now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "SIGNATURE" });
  });

  it("rejects tokens issued to another app or shop-shaped issuer", async () => {
    await expect(verifyShopifySessionToken({
      token: await token({ aud: "another-client" }),
      clientId,
      clientSecret,
      now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "AUDIENCE" });
    await expect(verifyShopifySessionToken({
      token: await token({ iss: "https://another-shop.myshopify.com/admin" }),
      clientId,
      clientSecret,
      now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "ISSUER" });
  });

  it("rejects expired or implausibly long-lived session tokens", async () => {
    const nowSeconds = Math.floor(now.getTime() / 1000);
    await expect(verifyShopifySessionToken({
      token: await token({ iat: nowSeconds - 120, nbf: nowSeconds - 120, exp: nowSeconds - 30 }),
      clientId,
      clientSecret,
      now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_EXPIRED", reason: "EXPIRED" });
    await expect(verifyShopifySessionToken({
      token: await token({ exp: nowSeconds + 3600 }),
      clientId,
      clientSecret,
      now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "LIFETIME" });
  });

  it("uses fixed diagnostic labels without including rejected claims", async () => {
    await expect(verifyShopifySessionToken({
      token: await token({ sub: null }), clientId, clientSecret, now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "CLAIMS" });
    await expect(verifyShopifySessionToken({
      token: await token({ dest: "https://memory-gifts.myshopify.com/invalid" }), clientId, clientSecret, now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "DESTINATION" });
    await expect(verifyShopifySessionToken({
      token: await token({ nbf: Math.floor(now.getTime() / 1000) + 10 }), clientId, clientSecret, now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_INVALID", reason: "NOT_YET_VALID" });
  });

  it("accepts only a strict Bearer JWT authorization header", async () => {
    const jwt = await token();
    expect(extractShopifyBearerToken(new Request("https://app.example.com", {
      headers: { authorization: `Bearer ${jwt}` },
    }))).toBe(jwt);
    expect(() => extractShopifyBearerToken(new Request("https://app.example.com")))
      .toThrowError(ShopifySessionTokenError);
  });
});

async function buyerToken(overrides: Record<string, unknown> = {}, omit: string[] = []) {
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const claims: Record<string, unknown> = {
    dest: "memory-gifts.myshopify.com",
    aud: clientId,
    exp: nowSeconds + 300,
    nbf: nowSeconds,
    iat: nowSeconds,
    jti: crypto.randomUUID(),
    ...overrides,
  };
  for (const key of omit) delete claims[key];
  const payload = base64Url(encoder.encode(JSON.stringify(claims)));
  return `${header}.${payload}.${await sign(`${header}.${payload}`)}`;
}

describe("Shopify buyer (checkout / customer account) session tokens", () => {
  it("derives only the shop from a bare-domain destination without a customer", async () => {
    const verified = await verifyShopifyBuyerSessionToken({ token: await buyerToken(), clientId, clientSecret, now });
    expect(verified.shopDomain).toBe("memory-gifts.myshopify.com");
  });

  it("accepts the https destination form", async () => {
    const verified = await verifyShopifyBuyerSessionToken({
      token: await buyerToken({ dest: "https://memory-gifts.myshopify.com" }),
      clientId,
      clientSecret,
      now,
    });
    expect(verified.shopDomain).toBe("memory-gifts.myshopify.com");
  });

  it("rejects other apps, non-Shopify destinations, bad signatures, and expiry", async () => {
    await expect(verifyShopifyBuyerSessionToken({ token: await buyerToken({ aud: "other" }), clientId, clientSecret, now }))
      .rejects.toMatchObject({ reason: "AUDIENCE" });
    await expect(verifyShopifyBuyerSessionToken({ token: await buyerToken({ dest: "evil.example.com" }), clientId, clientSecret, now }))
      .rejects.toMatchObject({ reason: "DESTINATION" });
    await expect(verifyShopifyBuyerSessionToken({ token: await buyerToken({ dest: "memory-gifts.myshopify.com/admin" }), clientId, clientSecret, now }))
      .rejects.toBeInstanceOf(ShopifySessionTokenError);
    await expect(verifyShopifyBuyerSessionToken({ token: await buyerToken(), clientId, clientSecret: "wrong", now }))
      .rejects.toMatchObject({ reason: "SIGNATURE" });
    const nowSeconds = Math.floor(now.getTime() / 1000);
    await expect(verifyShopifyBuyerSessionToken({
      token: await buyerToken({ iat: nowSeconds - 400, nbf: nowSeconds - 400, exp: nowSeconds - 100 }),
      clientId,
      clientSecret,
      now,
    })).rejects.toMatchObject({ code: "SHOPIFY_SESSION_TOKEN_EXPIRED" });
    await expect(verifyShopifyBuyerSessionToken({
      token: await buyerToken({ exp: nowSeconds + 3600 }),
      clientId,
      clientSecret,
      now,
    })).rejects.toMatchObject({ reason: "LIFETIME" });
  });

  it("does not accept a buyer token where staff identity is required", async () => {
    await expect(verifyShopifySessionToken({ token: await buyerToken(), clientId, clientSecret, now }))
      .rejects.toMatchObject({ reason: "CLAIMS" });
  });
});
