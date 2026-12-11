import { getShopifyBillingView } from "@/lib/application/shopify-billing";
import { storefrontCalibrationErrorResponse, storefrontCalibrationResponseHeaders } from "@/lib/application/storefront-calibration-errors";
import { getShopifyBillingConnection } from "@/lib/db/shopify-billing-repository";
import { countReadyShopifyProductionFiles } from "@/lib/db/shopify-onboarding-repository";
import { getStorefrontCalibrationWorkspace } from "@/lib/db/storefront-repository";
import { buildShopifyOnboarding } from "@/lib/domain/storefront/shopify-onboarding";
import { resolveShopifyEmbeddedActor, verifyShopifyRequestSession } from "@/lib/security/shopify-embedded-access";
import { enforceRequestRateLimit, requestRateLimitErrorResponse, requestRateLimitPolicies } from "@/lib/security/request-rate-limit";
import { ShopifySessionTokenError } from "@/lib/security/shopify-session-token";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const [session, actor] = await Promise.all([
      verifyShopifyRequestSession(request), resolveShopifyEmbeddedActor(request, "catalog:manage"),
    ]);
    await enforceRequestRateLimit({ policy: requestRateLimitPolicies.shopifyBillingRead, subject: `tenant:${actor.tenantId}` });
    const connection = await getShopifyBillingConnection(actor.tenantId, session.shopDomain);
    const [workspace, billing, readyProductionFiles] = await Promise.all([
      getStorefrontCalibrationWorkspace(actor.tenantId), getShopifyBillingView(actor.tenantId, connection.id),
      countReadyShopifyProductionFiles(actor.tenantId, connection.id),
    ]);
    const products = workspace.products.filter((product) => product.connectionId === connection.id);
    const data = buildShopifyOnboarding({
      planVerified: billing.canUsePaidFeatures,
      importedProducts: products.length,
      calibratedProducts: products.filter((product) => product.readiness.ready).length,
      publishedReadyProducts: products.filter((product) => product.status === "ACTIVE" && product.readiness.ready).length,
      readyProductionFiles,
    });
    return Response.json({ data }, { headers: storefrontCalibrationResponseHeaders });
  } catch (error) {
    const limited = requestRateLimitErrorResponse(error, storefrontCalibrationResponseHeaders);
    if (limited) return limited;
    if (error instanceof ShopifySessionTokenError) return Response.json({ error: { code: error.code } }, { status: 401, headers: storefrontCalibrationResponseHeaders });
    return storefrontCalibrationErrorResponse(error);
  }
}
