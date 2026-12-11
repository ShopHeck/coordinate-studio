import { z } from "zod";

import {
  recoverLatestFailedShopifyPaidOrder,
  ShopifyPaidOrderRecoveryError,
} from "@/lib/application/shopify-paid-order-recovery";
import {
  resolveShopifyEmbeddedActor,
  ShopifyEmbeddedAccessError,
  shopifyEmbeddedAccessHttpStatus,
  verifyShopifyRequestSession,
} from "@/lib/security/shopify-embedded-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";
import { ShopifySessionTokenError } from "@/lib/security/shopify-session-token";

export const dynamic = "force-dynamic";

const headers = {
  "cache-control": "private, no-store",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function errorResponse(error: unknown) {
  const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
  if (rateLimitResponse) return rateLimitResponse;
  if (error instanceof ShopifySessionTokenError) {
    return Response.json({ error: { code: error.code } }, { status: 401, headers });
  }
  if (error instanceof ShopifyEmbeddedAccessError) {
    return Response.json({ error: { code: error.code } }, {
      status: shopifyEmbeddedAccessHttpStatus(error),
      headers,
    });
  }
  if (error instanceof ShopifyPaidOrderRecoveryError) {
    const status = error.code === "SHOPIFY_PAID_ORDER_RECOVERY_TENANT_MISMATCH" ? 403 : 409;
    return Response.json({ error: { code: error.code } }, { status, headers });
  }
  if (error instanceof z.ZodError) {
    return Response.json({ error: { code: "SHOPIFY_PAID_ORDER_RECOVERY_INPUT_INVALID" } }, {
      status: 400,
      headers,
    });
  }
  console.error("shopify_paid_order_recovery.request_failed", {
    error: error instanceof Error ? error.name : "UnknownError",
  });
  return Response.json({ error: { code: "SHOPIFY_PAID_ORDER_RECOVERY_FAILED" } }, {
    status: 503,
    headers,
  });
}

/**
 * Operator-only retry for the latest failed paid-order delivery. Shopify is
 * queried again for authoritative order fields; a raw webhook body is never
 * retained, accepted from the browser, or replayed.
 */
export async function POST(request: Request) {
  try {
    const [session, actor] = await Promise.all([
      verifyShopifyRequestSession(request),
      resolveShopifyEmbeddedActor(request, "production:manage"),
    ]);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.shopifyPaidOrderRecovery,
      subject: `tenant:${actor.tenantId}`,
    });
    try {
      const data = await recoverLatestFailedShopifyPaidOrder(
        session.shopDomain,
        actor.tenantId,
      );
      return Response.json({ data }, { headers });
    } catch (error) {
      if (
        error instanceof ShopifyPaidOrderRecoveryError
        && error.code === "SHOPIFY_FAILED_PAID_WEBHOOK_NOT_FOUND"
      ) {
        return Response.json({
          data: {
            disposition: "no_recovery_needed",
            createdJobCount: 0,
            openIssueCount: 0,
          },
        }, { headers });
      }
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
}
