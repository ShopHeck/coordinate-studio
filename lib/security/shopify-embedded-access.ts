import "server-only";

import { MembershipStatus, TenantStatus } from "@prisma/client";

import { requireEnv } from "@/lib/config/env";
import { getShopifyMerchantIdentity } from "@/lib/db/shopify-merchant-repository";
import type { StaffActor, StaffCapability } from "@/lib/security/staff-access";
import {
  extractShopifyBearerToken,
  verifyShopifySessionToken,
} from "@/lib/security/shopify-session-token";
import { shopifyInboundClientSecrets } from "@/lib/security/shopify-client-secrets";
import { roleCan, type TenantRole } from "@/lib/security/tenant-access";

export class ShopifyEmbeddedAccessError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_EMBEDDED_AUTH_REQUIRED"
    | "SHOPIFY_EMBEDDED_IDENTITY_REQUIRED"
    | "SHOPIFY_EMBEDDED_MEMBERSHIP_REQUIRED"
    | "SHOPIFY_EMBEDDED_CAPABILITY_REQUIRED"
    | "SHOPIFY_EMBEDDED_TENANT_MISMATCH") {
    super(code);
  }
}

export async function verifyShopifyRequestSession(request: Request) {
  const token = extractShopifyBearerToken(request);
  let lastError: unknown;
  for (const clientSecret of shopifyInboundClientSecrets()) {
    try {
      return await verifyShopifySessionToken({
        token,
        clientId: requireEnv("SHOPIFY_CLIENT_ID"),
        clientSecret,
      });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export async function resolveShopifyEmbeddedActor(
  request: Request,
  capability: StaffCapability,
): Promise<StaffActor> {
  let session;
  try {
    session = await verifyShopifyRequestSession(request);
  } catch {
    throw new ShopifyEmbeddedAccessError("SHOPIFY_EMBEDDED_AUTH_REQUIRED");
  }
  const merchant = await getShopifyMerchantIdentity(session.shopDomain, session.externalUserId);
  if (!merchant) throw new ShopifyEmbeddedAccessError("SHOPIFY_EMBEDDED_IDENTITY_REQUIRED");
  if (merchant.connection && merchant.connection.tenantId !== merchant.tenantId) {
    throw new ShopifyEmbeddedAccessError("SHOPIFY_EMBEDDED_TENANT_MISMATCH");
  }
  if (
    merchant.tenant.deletedAt
    || merchant.user.deletedAt
    || !merchant.membership
    || merchant.membership.status !== MembershipStatus.ACTIVE
    || (merchant.tenant.status !== TenantStatus.TRIAL && merchant.tenant.status !== TenantStatus.ACTIVE)
    || merchant.membership.role === "CUSTOMER"
    || merchant.membership.role === "KIOSK_DEVICE"
  ) {
    throw new ShopifyEmbeddedAccessError("SHOPIFY_EMBEDDED_MEMBERSHIP_REQUIRED");
  }
  if (!roleCan(merchant.membership.role as TenantRole, capability)) {
    throw new ShopifyEmbeddedAccessError("SHOPIFY_EMBEDDED_CAPABILITY_REQUIRED");
  }
  return {
    tenantId: merchant.tenantId,
    tenantName: merchant.tenant.name,
    userId: merchant.userId,
    email: merchant.user.email,
    displayName: merchant.user.displayName,
    role: merchant.membership.role,
  };
}

export function shopifyEmbeddedAccessHttpStatus(error: ShopifyEmbeddedAccessError) {
  return error.code === "SHOPIFY_EMBEDDED_AUTH_REQUIRED" ? 401 : 403;
}
