import { removeStorefrontCalibrationProduct } from "@/lib/application/storefront-calibration";
import {
  storefrontCalibrationErrorResponse,
  storefrontCalibrationResponseHeaders,
} from "@/lib/application/storefront-calibration-errors";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    const { productId } = await context.params;
    const data = await removeStorefrontCalibrationProduct(actor, productId);
    return Response.json(
      { data },
      { headers: storefrontCalibrationResponseHeaders },
    );
  } catch (error) {
    return storefrontCalibrationErrorResponse(error);
  }
}
