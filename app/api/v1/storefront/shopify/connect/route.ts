import { NextResponse } from "next/server";
import { z } from "zod";

import { applicationBaseUrl, getServerEnv, isDeployedAppEnv, requireEnv } from "@/lib/config/env";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { normalizeShopifyShopDomain } from "@/lib/domain/storefront/product";
import { buildShopifyAuthorizationUrl, shopifyConfigured } from "@/lib/integrations/storefronts/shopify";
import { resolveStaffActor, StaffAccessError, staffAccessHttpStatus } from "@/lib/security/staff-access";
import { createShopifyOAuthState, newShopifyOAuthNonce } from "@/lib/security/shopify-oauth-state";

export const dynamic = "force-dynamic";
const SHOPIFY_OAUTH_COOKIE = "coordinate_shopify_oauth";

const bodySchema = z.object({ shopDomain: z.string().trim().min(1).max(255) }).strict();
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function POST(request: Request) {
  try {
    if (!shopifyConfigured()) {
      return Response.json({ error: { code: "SHOPIFY_NOT_CONFIGURED" } }, { status: 503, headers });
    }
    const requestOrigin = request.headers.get("origin");
    if (!requestOrigin || new URL(requestOrigin).origin !== applicationBaseUrl(request.url)) {
      return Response.json({ error: { code: "INVALID_REQUEST_ORIGIN" } }, { status: 403, headers });
    }
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "catalog:manage");
    const contentType = request.headers.get("content-type") ?? "";
    const raw = contentType.includes("application/json")
      ? await request.json()
      : Object.fromEntries(await request.formData());
    const body = bodySchema.parse(raw);
    const shopDomain = normalizeShopifyShopDomain(body.shopDomain);
    const state = await createShopifyOAuthState({
      tenantId: actor.tenantId,
      userId: actor.userId,
      shopDomain,
      nonce: newShopifyOAuthNonce(),
      expiresAt: Date.now() + 10 * 60_000,
    }, requireEnv("SESSION_HASH_SECRET"));
    const response = NextResponse.redirect(buildShopifyAuthorizationUrl(shopDomain, state), 303);
    response.cookies.set(SHOPIFY_OAUTH_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: isDeployedAppEnv(getServerEnv().APP_ENV),
      path: "/api/v1/storefront/shopify/callback",
      maxAge: 10 * 60,
    });
    response.headers.set("cache-control", "private, no-store");
    return response;
  } catch (error) {
    if (error instanceof StaffAccessError) {
      return Response.json({ error: { code: error.code } }, { status: staffAccessHttpStatus(error), headers });
    }
    if (error instanceof z.ZodError) {
      return Response.json({ error: { code: "INVALID_SHOPIFY_SHOP" } }, { status: 400, headers });
    }
    console.error("shopify_oauth.start_failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: { code: "SHOPIFY_CONNECT_FAILED" } }, { status: 503, headers });
  }
}
