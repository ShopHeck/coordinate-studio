import { changeStorefrontProductPublication } from "@/lib/application/storefront-calibration";
import { assertShopifyEntitlement } from "@/lib/application/shopify-billing";
import { getShopifyBillingConnection } from "@/lib/db/shopify-billing-repository";
import { storefrontPublicationSchema } from "@/lib/domain/catalog/calibration";
import {
  storefrontCalibrationErrorResponse,
  storefrontCalibrationResponseHeaders,
} from "@/lib/application/storefront-calibration-errors";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";
import { verifyShopifyRequestSession } from "@/lib/security/shopify-embedded-access";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    const { productId } = await context.params;
    const input = storefrontPublicationSchema.parse(await request.json());
    if (input.action === "publish" && request.headers.has("authorization")) {
      const session = await verifyShopifyRequestSession(request);
      const connection = await getShopifyBillingConnection(actor.tenantId, session.shopDomain);
      await assertShopifyEntitlement({
        tenantId: actor.tenantId,
        connectionId: connection.id,
        feature: "catalog:publish",
      });
    }
    const data = await changeStorefrontProductPublication(
      actor,
      productId,
      input,
    );
    return Response.json(
      { data },
      { headers: storefrontCalibrationResponseHeaders },
    );
  } catch (error) {
    return storefrontCalibrationErrorResponse(error);
  }
}
