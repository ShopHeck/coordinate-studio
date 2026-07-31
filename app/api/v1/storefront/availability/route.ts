import { getStorefrontAvailability, setStorefrontAvailability } from "@/lib/db/storefront-availability-repository";
import { storefrontAvailabilityUpdateSchema } from "@/lib/domain/storefront/availability";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";
import {
  storefrontCalibrationErrorResponse,
  storefrontCalibrationResponseHeaders,
} from "@/lib/application/storefront-calibration-errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    return Response.json(
      { data: await getStorefrontAvailability(actor.tenantId) },
      { headers: storefrontCalibrationResponseHeaders },
    );
  } catch (error) {
    return storefrontCalibrationErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.storefrontConfiguration,
      subject: `tenant:${actor.tenantId}:user:${actor.userId}`,
    });
    const body = storefrontAvailabilityUpdateSchema.parse(await request.json().catch(() => null));
    return Response.json(
      { data: await setStorefrontAvailability({
        tenantId: actor.tenantId,
        actorUserId: actor.userId,
        enabled: body.enabled,
      }) },
      { headers: storefrontCalibrationResponseHeaders },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, storefrontCalibrationResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    return storefrontCalibrationErrorResponse(error);
  }
}
