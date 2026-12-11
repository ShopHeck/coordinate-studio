import "server-only";

import { getActiveShopifyAccessToken } from "@/lib/application/storefront";
import {
  getLatestRecoverableShopifyPaidWebhook,
  processShopifyPaidOrder,
} from "@/lib/db/shopify-order-repository";
import {
  finishShopifyWebhook,
  getShopifyConnectionByDomain,
} from "@/lib/db/storefront-repository";
import { shopifyShopDomainSchema } from "@/lib/domain/storefront/product";
import { getShopifyPaidOrder } from "@/lib/integrations/storefronts/shopify";

export class ShopifyPaidOrderRecoveryError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_CONNECTION_NOT_FOUND"
    | "SHOPIFY_FAILED_PAID_WEBHOOK_NOT_FOUND"
    | "SHOPIFY_PAID_ORDER_RECOVERY_TENANT_MISMATCH") {
    super(code);
  }
}

/**
 * Explicitly replays one failed paid-order reducer from Shopify-authoritative
 * GraphQL fields. The event ID and database uniqueness constraints make the
 * replay idempotent without retaining or reusing a raw webhook body.
 */
export async function recoverLatestFailedShopifyPaidOrder(
  rawShopDomain: string,
  expectedTenantId?: string,
) {
  const shopDomain = shopifyShopDomainSchema.parse(rawShopDomain);
  const connection = await getShopifyConnectionByDomain(shopDomain);
  if (!connection) throw new ShopifyPaidOrderRecoveryError("SHOPIFY_CONNECTION_NOT_FOUND");
  if (expectedTenantId && connection.tenantId !== expectedTenantId) {
    throw new ShopifyPaidOrderRecoveryError("SHOPIFY_PAID_ORDER_RECOVERY_TENANT_MISMATCH");
  }
  const webhook = await getLatestRecoverableShopifyPaidWebhook(connection.tenantId, shopDomain);
  if (!webhook) {
    throw new ShopifyPaidOrderRecoveryError("SHOPIFY_FAILED_PAID_WEBHOOK_NOT_FOUND");
  }
  const auth = await getActiveShopifyAccessToken(connection.tenantId, connection.id);
  const order = await getShopifyPaidOrder({
    shopDomain,
    accessToken: auth.accessToken,
    orderId: webhook.externalOrderId,
  });
  const result = await processShopifyPaidOrder({
    connection: {
      id: connection.id,
      tenantId: connection.tenantId,
      shopDomain,
    },
    webhookEventId: webhook.id,
    order,
  });
  await finishShopifyWebhook({
    tenantId: connection.tenantId,
    webhookId: webhook.id,
    connectionId: connection.id,
  });
  return {
    disposition: result.disposition,
    createdJobCount: result.createdJobCount,
    openIssueCount: result.openIssueCount,
    recoveredEventCreatedAt: webhook.createdAt.toISOString(),
  };
}
