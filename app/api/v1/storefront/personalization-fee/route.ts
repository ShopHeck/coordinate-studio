import {
  personalizationFeeErrorResponse,
  personalizationFeeHeaders,
  readPersonalizationFeeSettings,
  updatePersonalizationFeeSettings,
} from "@/lib/application/storefront-personalization-fee";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    const connectionId = new URL(request.url).searchParams.get("connectionId") ?? "";
    return Response.json(
      { data: await readPersonalizationFeeSettings(actor, connectionId) },
      { headers: personalizationFeeHeaders },
    );
  } catch (error) {
    return personalizationFeeErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.storefrontConfiguration,
      subject: `tenant:${actor.tenantId}:user:${actor.userId}`,
    });
    return Response.json(
      { data: await updatePersonalizationFeeSettings(actor, await request.json().catch(() => null)) },
      { headers: personalizationFeeHeaders },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, personalizationFeeHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    return personalizationFeeErrorResponse(error);
  }
}
