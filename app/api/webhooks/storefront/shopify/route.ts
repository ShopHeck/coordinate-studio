import { z } from "zod";

import { refreshLinkedShopifyProduct } from "@/lib/application/storefront";
import {
  archiveLinkedShopifyProduct,
  disconnectShopifyConnection,
  finishShopifyWebhook,
  getShopifyConnectionByDomain,
  recordShopifyWebhook,
} from "@/lib/db/storefront-repository";
import {
  processShopifyOrderCancellation,
  processShopifyPaidOrder,
  processShopifyRefund,
} from "@/lib/db/shopify-order-repository";
import { shopifyShopDomainSchema } from "@/lib/domain/storefront/product";
import {
  normalizeShopifyOrderCancellation,
  normalizeShopifyPaidOrder,
  normalizeShopifyRefund,
  parseShopifyWebhookJson,
} from "@/lib/domain/storefront/shopify-order";
import { shopifyConfigured, verifyShopifyWebhook } from "@/lib/integrations/storefronts/shopify";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

const productPayloadSchema = z.object({
  id: z.union([z.string().regex(/^\d+$/), z.number().int().positive()]).optional(),
  admin_graphql_api_id: z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/).optional(),
}).passthrough().refine((value) => value.id !== undefined || value.admin_graphql_api_id !== undefined);

function productId(payload: z.infer<typeof productPayloadSchema>) {
  const value = payload.admin_graphql_api_id?.split("/").at(-1) ?? String(payload.id);
  if (!value || !/^\d+$/.test(value)) throw new Error("SHOPIFY_WEBHOOK_PRODUCT_ID_INVALID");
  return value;
}

export async function POST(request: Request) {
  if (!shopifyConfigured()) return Response.json({ error: { code: "SHOPIFY_NOT_CONFIGURED" } }, { status: 503, headers });
  const rawBody = await request.text();
  const signature = request.headers.get("x-shopify-hmac-sha256");
  if (!await verifyShopifyWebhook(rawBody, signature)) {
    return Response.json({ error: { code: "INVALID_SHOPIFY_SIGNATURE" } }, { status: 401, headers });
  }
  try {
    const shopDomain = shopifyShopDomainSchema.parse(request.headers.get("x-shopify-shop-domain"));
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.shopifyWebhook,
      subject: `shop:${shopDomain}`,
    });
    const topic = z.string().min(1).max(100).parse(request.headers.get("x-shopify-topic")).toLowerCase();
    const webhookExternalId = z.string().min(1).max(255).parse(
      request.headers.get("x-shopify-webhook-id") ?? request.headers.get("x-shopify-event-id"),
    );
    const connection = await getShopifyConnectionByDomain(shopDomain);
    if (!connection) return Response.json({ data: { disposition: "ignored", code: "SHOPIFY_CONNECTION_NOT_FOUND" } }, { headers });
    const parsedBody = parseShopifyWebhookJson(rawBody);
    const numericProductId = topic.startsWith("products/") ? productId(productPayloadSchema.parse(parsedBody)) : undefined;
    const paidOrder = topic === "orders/paid" ? normalizeShopifyPaidOrder(parsedBody) : undefined;
    const cancelledOrder = topic === "orders/cancelled"
      ? normalizeShopifyOrderCancellation(parsedBody)
      : undefined;
    const refund = topic === "refunds/create" ? normalizeShopifyRefund(parsedBody) : undefined;
    const recorded = await recordShopifyWebhook({
      tenantId: connection.tenantId,
      externalId: webhookExternalId,
      eventType: topic,
      shopDomain,
      externalProductId: numericProductId ? `gid://shopify/Product/${numericProductId}` : undefined,
      externalOrderId: paidOrder?.externalOrderId
        ?? cancelledOrder?.externalOrderId
        ?? refund?.externalOrderId,
    });
    if (!recorded.created && recorded.webhook.processedAt) {
      return Response.json({ data: { disposition: "duplicate" } }, { headers });
    }
    try {
      let result: { disposition: string; code?: string };
      if (topic === "products/update") {
        result = await refreshLinkedShopifyProduct(shopDomain, numericProductId!);
      } else if (topic === "products/delete") {
        const archived = await archiveLinkedShopifyProduct(
          connection.tenantId,
          connection.id,
          `gid://shopify/Product/${numericProductId}`,
        );
        result = { disposition: archived ? "archived" : "ignored", code: archived ? undefined : "SHOPIFY_PRODUCT_NOT_SELECTED" };
      } else if (topic === "app/uninstalled") {
        await disconnectShopifyConnection(connection.tenantId, connection.id);
        result = { disposition: "disconnected" };
      } else if (topic === "orders/paid" && paidOrder) {
        result = await processShopifyPaidOrder({
          connection: {
            id: connection.id,
            tenantId: connection.tenantId,
            shopDomain: connection.shopDomain,
          },
          webhookEventId: recorded.webhook.id,
          order: paidOrder,
        });
      } else if (topic === "orders/cancelled" && cancelledOrder) {
        result = await processShopifyOrderCancellation({
          connection: {
            id: connection.id,
            tenantId: connection.tenantId,
            shopDomain: connection.shopDomain,
          },
          webhookEventId: recorded.webhook.id,
          cancellation: cancelledOrder,
        });
      } else if (topic === "refunds/create" && refund) {
        result = await processShopifyRefund({
          connection: {
            id: connection.id,
            tenantId: connection.tenantId,
            shopDomain: connection.shopDomain,
          },
          webhookEventId: recorded.webhook.id,
          refund,
        });
      } else {
        result = { disposition: "ignored", code: "SHOPIFY_TOPIC_UNSUPPORTED" };
      }
      await finishShopifyWebhook({ tenantId: connection.tenantId, webhookId: recorded.webhook.id, connectionId: connection.id });
      return Response.json({ data: result }, { headers });
    } catch (error) {
      const code = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : "SHOPIFY_WEBHOOK_PROCESSING_FAILED";
      await finishShopifyWebhook({ tenantId: connection.tenantId, webhookId: recorded.webhook.id, connectionId: connection.id, error: code });
      throw error;
    }
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    console.error("shopify_webhook.failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: { code: "SHOPIFY_WEBHOOK_PROCESSING_FAILED" } }, { status: 503, headers });
  }
}
