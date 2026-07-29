import "server-only";

import { MembershipStatus, StorefrontConnectionStatus, TenantStatus } from "@prisma/client";
import { z } from "zod";

import { requireEnv } from "@/lib/config/env";
import { storefrontApiVersion, storefrontCredentialContext } from "@/lib/application/storefront";
import {
  ensureShopifyCalibrationDefaults,
  getShopifyMerchantIdentity,
  provisionShopifyMerchantIdentity,
  ShopifyMerchantRepositoryError,
  touchShopifyMerchantIdentity,
} from "@/lib/db/shopify-merchant-repository";
import { upsertShopifyConnection } from "@/lib/db/storefront-repository";
import {
  exchangeShopifySessionToken,
  exchangeShopifySessionUser,
  getShopifyShop,
  shopifyScopes,
} from "@/lib/integrations/storefronts/shopify";
import { encryptCredential } from "@/lib/security/credential-envelope";
import type { ShopifySessionContext } from "@/lib/security/shopify-session-token";
import { roleCan, type TenantRole } from "@/lib/security/tenant-access";

const shopSchema = z.object({
  id: z.string().min(1).max(255),
  name: z.string().trim().min(1).max(255),
  currencyCode: z.string().regex(/^[A-Z]{3}$/),
}).strict();

export class ShopifyEmbeddedApplicationError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_EMBEDDED_ACCESS_DENIED"
    | "SHOPIFY_EMBEDDED_TENANT_MISMATCH"
    | "SHOPIFY_EMBEDDED_USER_MISMATCH"
    | "SHOPIFY_EMBEDDED_PROVISIONING_FAILED") {
    super(code);
  }
}

type Merchant = NonNullable<Awaited<ReturnType<typeof getShopifyMerchantIdentity>>>;

function assertAuthorizedMerchant(merchant: Merchant) {
  if (
    merchant.tenant.deletedAt
    || merchant.user.deletedAt
    || !merchant.membership
    || merchant.membership.status !== MembershipStatus.ACTIVE
    || (merchant.tenant.status !== TenantStatus.TRIAL && merchant.tenant.status !== TenantStatus.ACTIVE)
    || !roleCan(merchant.membership.role as TenantRole, "catalog:manage")
  ) {
    throw new ShopifyEmbeddedApplicationError("SHOPIFY_EMBEDDED_ACCESS_DENIED");
  }
  if (merchant.connection && merchant.connection.tenantId !== merchant.tenantId) {
    throw new ShopifyEmbeddedApplicationError("SHOPIFY_EMBEDDED_TENANT_MISMATCH");
  }
  return merchant;
}

function reusableConnection(merchant: Merchant, requiredScopes: string[], now: Date) {
  const connection = merchant.connection;
  if (
    !connection
    || connection.tenantId !== merchant.tenantId
    || connection.status !== StorefrontConnectionStatus.ACTIVE
    || connection.disconnectedAt
    || !connection.externalShopId
    || requiredScopes.some((scope) => !connection.scopes.includes(scope))
  ) return null;
  if (connection.tokenExpiresAt && connection.tokenExpiresAt.getTime() <= now.getTime() + 5 * 60_000) return null;
  if (connection.refreshTokenExpiresAt && connection.refreshTokenExpiresAt <= now) return null;
  return connection;
}

async function tenantSlug(shopDomain: string) {
  const storeName = shopDomain.replace(/\.myshopify\.com$/, "")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50) || "shop";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(shopDomain)));
  const suffix = Array.from(digest.slice(0, 6), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `shopify-${storeName}-${suffix}`;
}

function displayName(user: { first_name: string; last_name: string }) {
  const value = `${user.first_name} ${user.last_name}`.trim();
  return value ? value.slice(0, 255) : null;
}

function result(merchant: Merchant, connection: {
  id: string;
  shopDomain: string;
  displayName: string | null;
  status: StorefrontConnectionStatus;
  scopes: string[];
  apiVersion: string;
}) {
  const authorized = assertAuthorizedMerchant(merchant);
  const themeEditor = new URL(`https://${connection.shopDomain}/admin/themes/current/editor`);
  themeEditor.searchParams.set("template", "product");
  themeEditor.searchParams.set(
    "addAppBlockId",
    `${requireEnv("SHOPIFY_CLIENT_ID")}/coordinate-studio`,
  );
  themeEditor.searchParams.set("target", "mainSection");
  return {
    actor: {
      tenantId: authorized.tenantId,
      tenantName: authorized.tenant.name,
      userId: authorized.userId,
      displayName: authorized.user.displayName,
      role: authorized.membership!.role,
    },
    shop: {
      domain: connection.shopDomain,
      name: connection.displayName ?? authorized.tenant.name,
    },
    connection: {
      id: connection.id,
      status: connection.status,
      scopes: connection.scopes,
      apiVersion: connection.apiVersion,
    },
    storefront: {
      themeEditorUrl: themeEditor.toString(),
      proxyPath: "/apps/coordinate-studio",
      blockHandle: "coordinate-studio",
    },
  };
}

export async function bootstrapVerifiedShopifyMerchant(input: {
  sessionToken: string;
  session: ShopifySessionContext;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const requiredScopes = shopifyScopes();
  let merchant = await getShopifyMerchantIdentity(input.session.shopDomain, input.session.externalUserId);
  if (merchant) {
    assertAuthorizedMerchant(merchant);
    const connection = reusableConnection(merchant, requiredScopes, now);
    if (connection) {
      await ensureShopifyCalibrationDefaults(merchant.tenantId);
      await touchShopifyMerchantIdentity({
        tenantId: merchant.tenantId,
        shopDomain: input.session.shopDomain,
        externalUserId: input.session.externalUserId,
      });
      return result(merchant, connection);
    }
  }

  const exchange = await Promise.all([
    exchangeShopifySessionToken(input.session.shopDomain, input.sessionToken),
    merchant ? Promise.resolve(null) : exchangeShopifySessionUser(input.session.shopDomain, input.sessionToken),
  ]).then(async ([tokenSet, user]) => ({
    tokens: tokenSet,
    user,
    shop: shopSchema.parse(await getShopifyShop({
      shopDomain: input.session.shopDomain,
      accessToken: tokenSet.accessToken,
    })),
  }));

  if (!merchant) {
    if (!exchange.user || exchange.user.id !== input.session.externalUserId) {
      throw new ShopifyEmbeddedApplicationError("SHOPIFY_EMBEDDED_USER_MISMATCH");
    }
    merchant = await provisionShopifyMerchantIdentity({
      shopDomain: input.session.shopDomain,
      externalUserId: input.session.externalUserId,
      tenantSlug: await tenantSlug(input.session.shopDomain),
      shopName: exchange.shop.name,
      currency: exchange.shop.currencyCode,
      displayName: displayName(exchange.user),
      accountOwner: exchange.user.account_owner,
    });
  }
  if (!merchant) throw new ShopifyEmbeddedApplicationError("SHOPIFY_EMBEDDED_PROVISIONING_FAILED");
  assertAuthorizedMerchant(merchant);
  await ensureShopifyCalibrationDefaults(merchant.tenantId);

  const context = storefrontCredentialContext(merchant.tenantId, input.session.shopDomain);
  const connection = await upsertShopifyConnection({
    tenantId: merchant.tenantId,
    actorUserId: merchant.userId,
    shopDomain: input.session.shopDomain,
    externalShopId: exchange.shop.id,
    displayName: exchange.shop.name,
    accessTokenCiphertext: await encryptCredential(exchange.tokens.accessToken, context),
    refreshTokenCiphertext: await encryptCredential(exchange.tokens.refreshToken, context),
    tokenExpiresAt: exchange.tokens.expiresAt,
    refreshTokenExpiresAt: exchange.tokens.refreshTokenExpiresAt,
    scopes: exchange.tokens.scopes,
    apiVersion: storefrontApiVersion(),
  });
  return result(merchant, connection);
}

export function shopifyEmbeddedApplicationHttpStatus(error: ShopifyEmbeddedApplicationError | ShopifyMerchantRepositoryError) {
  if (
    error instanceof ShopifyEmbeddedApplicationError
    && (error.code === "SHOPIFY_EMBEDDED_ACCESS_DENIED" || error.code === "SHOPIFY_EMBEDDED_TENANT_MISMATCH")
  ) return 403;
  if (error instanceof ShopifyMerchantRepositoryError) return 409;
  return 503;
}
