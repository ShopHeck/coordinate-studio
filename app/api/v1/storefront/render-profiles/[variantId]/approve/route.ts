import { approveStorefrontCalibration } from "@/lib/application/storefront-calibration";
import {
  storefrontCalibrationErrorResponse,
  storefrontCalibrationResponseHeaders,
} from "@/lib/application/storefront-calibration-errors";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";

export async function POST(
  request: Request,
  context: { params: Promise<{ variantId: string }> },
) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    const { variantId } = await context.params;
    const data = await approveStorefrontCalibration(actor, variantId, await request.json());
    return Response.json(
      { data },
      { headers: storefrontCalibrationResponseHeaders },
    );
  } catch (error) {
    return storefrontCalibrationErrorResponse(error);
  }
}
