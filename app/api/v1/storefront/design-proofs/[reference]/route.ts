import { DesignProofNotFoundError, renderSignedDesignProof } from "@/lib/application/design-proofs";
import {
  enforceNetworkRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

const errorHeaders = {
  "cache-control": "no-store",
  "content-type": "text/plain; charset=utf-8",
  "x-content-type-options": "nosniff",
};

/**
 * Signed, short-lived proof image. Rendered from the immutable approved
 * snapshot by the allowlisted SVG builder; served with a sandboxing CSP so the
 * document can never run script even if opened directly.
 */
export async function GET(request: Request, context: { params: Promise<{ reference: string }> }) {
  try {
    await enforceNetworkRateLimit(request, requestRateLimitPolicies.designProofImage);
    const { reference } = await context.params;
    const url = new URL(request.url);
    const svg = await renderSignedDesignProof({
      reference,
      exp: url.searchParams.get("exp"),
      sig: url.searchParams.get("sig"),
    });
    return new Response(svg, {
      headers: {
        "content-type": "image/svg+xml; charset=utf-8",
        "cache-control": "private, max-age=600",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "cross-origin-resource-policy": "cross-origin",
        "access-control-allow-origin": "*",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
      },
    });
  } catch (error) {
    const rateLimited = requestRateLimitErrorResponse(error, errorHeaders);
    if (rateLimited) return rateLimited;
    if (error instanceof DesignProofNotFoundError) {
      return new Response("Not found", { status: 404, headers: errorHeaders });
    }
    console.error("design_proof_image.failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return new Response("Unavailable", { status: 503, headers: errorHeaders });
  }
}
