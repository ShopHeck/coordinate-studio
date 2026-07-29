import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { storefrontApiVersion, storefrontCredentialContext } from "@/lib/application/storefront";
import { applicationBaseUrl, requireEnv } from "@/lib/config/env";
import { upsertShopifyConnection } from "@/lib/db/storefront-repository";
import { shopifyShopDomainSchema } from "@/lib/domain/storefront/product";
import {
  exchangeShopifyAuthorizationCode,
  listShopifyProducts,
  verifyShopifyOAuthQuery,
} from "@/lib/integrations/storefronts/shopify";
import { encryptCredential } from "@/lib/security/credential-envelope";
import { resolveStaffActor } from "@/lib/security/staff-access";
import { verifyShopifyOAuthState } from "@/lib/security/shopify-oauth-state";

export const dynamic = "force-dynamic";
const SHOPIFY_OAUTH_COOKIE = "coordinate_shopify_oauth";

const callbackSchema = z.object({
  shop: shopifyShopDomainSchema,
  code: z.string().min(1).optional(),
  error: z.string().min(1).optional(),
  state: z.string().min(1),
  hmac: z.string().regex(/^[a-f0-9]{64}$/i),
}).passthrough().refine((value) => Boolean(value.code || value.error));

function dashboardRedirect(request: Request, result: "connected" | "cancelled" | "failed") {
  const response = NextResponse.redirect(new URL(`/dashboard/products?shopify=${result}`, applicationBaseUrl(request.url)), 303);
  response.cookies.set(SHOPIFY_OAUTH_COOKIE, "", { path: "/api/v1/storefront/shopify/callback", maxAge: 0 });
  response.headers.set("cache-control", "private, no-store");
  return response;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = callbackSchema.parse(Object.fromEntries(url.searchParams));
    if (!await verifyShopifyOAuthQuery(url.searchParams)) return dashboardRedirect(request, "failed");
    const cookieState = (await cookies()).get(SHOPIFY_OAUTH_COOKIE)?.value;
    if (!cookieState || cookieState !== query.state) return dashboardRedirect(request, "failed");
    const state = await verifyShopifyOAuthState(query.state, requireEnv("SESSION_HASH_SECRET"));
    if (!state || state.shopDomain !== query.shop) return dashboardRedirect(request, "failed");
    const actor = await resolveStaffActor(state.tenantId, "catalog:manage");
    if (actor.userId !== state.userId) return dashboardRedirect(request, "failed");
    if (query.error) return dashboardRedirect(request, "cancelled");
    if (!query.code) return dashboardRedirect(request, "failed");

    const tokens = await exchangeShopifyAuthorizationCode(query.shop, query.code);
    const shopData = await listShopifyProducts({ shopDomain: query.shop, accessToken: tokens.accessToken });
    const context = storefrontCredentialContext(actor.tenantId, query.shop);
    await upsertShopifyConnection({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      shopDomain: query.shop,
      externalShopId: shopData.shop.id,
      displayName: shopData.shop.name,
      accessTokenCiphertext: await encryptCredential(tokens.accessToken, context),
      refreshTokenCiphertext: await encryptCredential(tokens.refreshToken, context),
      tokenExpiresAt: tokens.expiresAt,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      scopes: tokens.scopes,
      apiVersion: storefrontApiVersion(),
    });
    return dashboardRedirect(request, "connected");
  } catch (error) {
    console.error("shopify_oauth.callback_failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return dashboardRedirect(request, "failed");
  }
}
