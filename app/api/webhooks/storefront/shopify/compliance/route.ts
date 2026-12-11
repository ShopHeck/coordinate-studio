import { z } from "zod";

import {
  getShopifyConnectionForPrivacy,
  processShopifyPrivacyRequest,
} from "@/lib/db/privacy-repository";
import {
  buildShopifyPrivacyReferences,
  normalizeShopifyPrivacyRequest,
  parseShopifyPrivacyJson,
  shopifyPrivacyTopicSchema,
} from "@/lib/domain/privacy/shopify";
import { shopifyShopDomainSchema } from "@/lib/domain/storefront/product";
import {
  shopifyConfigured,
  verifyShopifyWebhook,
} from "@/lib/integrations/storefronts/shopify";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

const responseHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};
const maximumBodyBytes = 256 * 1024;

function connectionShopIdMatches(storedShopId: string, payloadShopId: string) {
  return (storedShopId.split("/").at(-1) ?? storedShopId) === payloadShopId;
}

export async function POST(request: Request) {
  if (!shopifyConfigured()) {
    return Response.json(
      { error: { code: "SHOPIFY_NOT_CONFIGURED" } },
      { status: 503, headers: responseHeaders },
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maximumBodyBytes) {
    return Response.json(
      { error: { code: "SHOPIFY_PRIVACY_PAYLOAD_TOO_LARGE" } },
      { status: 413, headers: responseHeaders },
    );
  }

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > maximumBodyBytes) {
    return Response.json(
      { error: { code: "SHOPIFY_PRIVACY_PAYLOAD_TOO_LARGE" } },
      { status: 413, headers: responseHeaders },
    );
  }

  const signature = request.headers.get("x-shopify-hmac-sha256");
  if (!await verifyShopifyWebhook(rawBody, signature)) {
    return Response.json(
      { error: { code: "INVALID_SHOPIFY_SIGNATURE" } },
      { status: 401, headers: responseHeaders },
    );
  }

  try {
    const headerShopDomain = shopifyShopDomainSchema.parse(
      request.headers.get("x-shopify-shop-domain"),
    );
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.shopifyComplianceWebhook,
      subject: `shop:${headerShopDomain}`,
    });
    const topic = shopifyPrivacyTopicSchema.parse(
      request.headers.get("x-shopify-topic")?.toLowerCase(),
    );
    const webhookExternalId = z.string().min(1).max(255).parse(
      request.headers.get("x-shopify-webhook-id")
      ?? request.headers.get("x-shopify-event-id"),
    );
    const normalized = normalizeShopifyPrivacyRequest(
      topic,
      parseShopifyPrivacyJson(rawBody),
      { trustedShopDomain: headerShopDomain },
    );
    if (normalized.shopDomain !== headerShopDomain) {
      return Response.json(
        { error: { code: "SHOPIFY_PRIVACY_SHOP_MISMATCH" } },
        { status: 400, headers: responseHeaders },
      );
    }

    const connection = await getShopifyConnectionForPrivacy(headerShopDomain);
    if (!connection) {
      return Response.json(
        { data: { disposition: "ignored", code: "SHOPIFY_CONNECTION_NOT_FOUND" } },
        { headers: responseHeaders },
      );
    }
    if (
      connection.externalShopId
      && !connectionShopIdMatches(connection.externalShopId, normalized.shopId)
    ) {
      return Response.json(
        { error: { code: "SHOPIFY_PRIVACY_SHOP_ID_MISMATCH" } },
        { status: 400, headers: responseHeaders },
      );
    }

    const references = await buildShopifyPrivacyReferences(connection.id, normalized);
    const result = await processShopifyPrivacyRequest({
      connection,
      webhookExternalId,
      request: normalized,
      references,
    });
    return Response.json({ data: result }, { headers: responseHeaders });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, responseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    console.error("shopify_privacy_webhook.failed", {
      error: error instanceof Error ? error.name : "UnknownError",
      validationPaths: error instanceof z.ZodError
        ? error.issues.map((issue) => issue.path.join(".")).filter(Boolean)
        : undefined,
    });
    return Response.json(
      { error: { code: "SHOPIFY_PRIVACY_WEBHOOK_PROCESSING_FAILED" } },
      { status: 503, headers: responseHeaders },
    );
  }
}
