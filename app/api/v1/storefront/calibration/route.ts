import {
  loadStorefrontCalibrationWorkspace,
} from "@/lib/application/storefront-calibration";
import {
  storefrontCalibrationErrorResponse,
  storefrontCalibrationResponseHeaders,
} from "@/lib/application/storefront-calibration-errors";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    return Response.json(
      { data: await loadStorefrontCalibrationWorkspace(actor) },
      { headers: storefrontCalibrationResponseHeaders },
    );
  } catch (error) {
    return storefrontCalibrationErrorResponse(error);
  }
}
