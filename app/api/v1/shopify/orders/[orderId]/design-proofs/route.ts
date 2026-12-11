import {
  adminOrderDesignProofs,
  extensionCorsHeaders,
  extensionJsonHeaders,
} from "@/lib/application/design-proofs";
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

export function OPTIONS() {
  return new Response(null, { status: 204, headers: extensionCorsHeaders });
}

/**
 * Admin order-details block: proofs, production status, and open review issues
 * for one Shopify order, scoped to the verified staff member's tenant and shop.
 */
export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    const [session, actor] = await Promise.all([
      verifyShopifyRequestSession(request),
      resolveShopifyEmbeddedActor(request, "production:read"),
    ]);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.shopifyAdminOrderProof,
      subject: `tenant:${actor.tenantId}:user:${actor.userId}`,
    });
    const { orderId } = await context.params;
    const data = await adminOrderDesignProofs({
      requestUrl: request.url,
      tenantId: actor.tenantId,
      shopDomain: session.shopDomain,
      orderId,
    });
    // An order with no personalized lines is never ingested; that is not an error.
    return Response.json({ data }, { headers: extensionJsonHeaders });
  } catch (error) {
    const rateLimited = requestRateLimitErrorResponse(error, extensionJsonHeaders);
    if (rateLimited) return rateLimited;
    if (error instanceof ShopifySessionTokenError) {
      return Response.json({ error: { code: error.code } }, { status: 401, headers: extensionJsonHeaders });
    }
    if (error instanceof ShopifyEmbeddedAccessError) {
      return Response.json({ error: { code: error.code } }, {
        status: shopifyEmbeddedAccessHttpStatus(error),
        headers: extensionJsonHeaders,
      });
    }
    console.error("shopify_admin_order_proofs.failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: { code: "DESIGN_PROOF_UNAVAILABLE" } }, { status: 503, headers: extensionJsonHeaders });
  }
}
