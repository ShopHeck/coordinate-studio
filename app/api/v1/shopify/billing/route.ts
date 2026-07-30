import {
  getShopifyBillingView,
  ShopifyBillingApplicationError,
  synchronizeVerifiedShopifySubscription,
} from "@/lib/application/shopify-billing";
import {
  getShopifyBillingConnection,
  ShopifyBillingRepositoryError,
} from "@/lib/db/shopify-billing-repository";
import {
  ShopifyAppPricingProviderError,
} from "@/lib/integrations/billing/shopify-app-pricing";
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
  if (error instanceof ShopifyBillingRepositoryError) {
    return Response.json({ error: { code: error.code } }, { status: 409, headers });
  }
  if (
    error instanceof ShopifyBillingApplicationError
    || error instanceof ShopifyAppPricingProviderError
  ) {
    const status = error.code === "SHOPIFY_APP_PRICING_NOT_CONFIGURED" ? 503 : 502;
    return Response.json({ error: { code: error.code } }, { status, headers });
  }
  console.error("shopify_billing.request_failed", {
    error: error instanceof Error ? error.name : "UnknownError",
  });
  return Response.json({ error: { code: "SHOPIFY_BILLING_REQUEST_FAILED" } }, { status: 503, headers });
}

export async function GET(request: Request) {
  try {
    const [session, actor] = await Promise.all([
      verifyShopifyRequestSession(request),
      resolveShopifyEmbeddedActor(request, "catalog:manage"),
    ]);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.shopifyBillingRead,
      subject: `tenant:${actor.tenantId}`,
    });
    const connection = await getShopifyBillingConnection(actor.tenantId, session.shopDomain);
    const data = await getShopifyBillingView(actor.tenantId, connection.id);
    return Response.json({ data }, { headers });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const [session, actor] = await Promise.all([
      verifyShopifyRequestSession(request),
      resolveShopifyEmbeddedActor(request, "catalog:manage"),
    ]);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.shopifyBillingSync,
      subject: `tenant:${actor.tenantId}`,
    });
    const data = await synchronizeVerifiedShopifySubscription({
      tenantId: actor.tenantId,
      shopDomain: session.shopDomain,
    });
    return Response.json({ data }, { headers });
  } catch (error) {
    return errorResponse(error);
  }
}
