import { z } from "zod";

import {
  buyerDesignProofs,
  extensionCorsHeaders,
  extensionJsonHeaders,
} from "@/lib/application/design-proofs";
import { verifyShopifyBuyerRequest } from "@/lib/security/shopify-buyer-access";
import {
  enforceNetworkRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";
import { ShopifySessionTokenError } from "@/lib/security/shopify-session-token";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return new Response(null, { status: 204, headers: extensionCorsHeaders });
}

/**
 * Thank-you / Order status extension: exchange the buyer's own opaque design
 * references for short-lived signed proof image URLs. Shop authority comes only
 * from the verified session token.
 */
export async function POST(request: Request) {
  try {
    await enforceNetworkRateLimit(request, requestRateLimitPolicies.shopifyBuyerDesignProof);
    const session = await verifyShopifyBuyerRequest(request);
    const proofs = await buyerDesignProofs({
      requestUrl: request.url,
      shopDomain: session.shopDomain,
      body: await request.json().catch(() => null),
    });
    return Response.json({ data: { proofs } }, { headers: extensionJsonHeaders });
  } catch (error) {
    const rateLimited = requestRateLimitErrorResponse(error, extensionJsonHeaders);
    if (rateLimited) return rateLimited;
    if (error instanceof ShopifySessionTokenError) {
      return Response.json({ error: { code: error.code } }, { status: 401, headers: extensionJsonHeaders });
    }
    if (error instanceof z.ZodError) {
      return Response.json({ error: { code: "DESIGN_PROOF_INPUT_INVALID" } }, { status: 400, headers: extensionJsonHeaders });
    }
    console.error("shopify_buyer_design_proofs.failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json({ error: { code: "DESIGN_PROOF_UNAVAILABLE" } }, { status: 503, headers: extensionJsonHeaders });
  }
}
