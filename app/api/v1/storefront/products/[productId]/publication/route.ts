import { changeStorefrontProductPublication } from "@/lib/application/storefront-calibration";
import { storefrontPublicationSchema } from "@/lib/domain/catalog/calibration";
import {
  storefrontCalibrationErrorResponse,
  storefrontCalibrationResponseHeaders,
} from "@/lib/application/storefront-calibration-errors";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    const { productId } = await context.params;
    const input = storefrontPublicationSchema.parse(await request.json());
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
