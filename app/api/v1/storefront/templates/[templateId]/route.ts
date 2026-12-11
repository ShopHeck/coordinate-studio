import {
  archiveMerchantDesignTemplate,
  designTemplateErrorResponse,
  designTemplateHeaders,
  updateMerchantDesignTemplate,
} from "@/lib/application/design-templates";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ templateId: string }> };

async function limitedActor(request: Request) {
  const actor = await resolveStorefrontCatalogActor(request);
  await enforceRequestRateLimit({
    policy: requestRateLimitPolicies.storefrontConfiguration,
    subject: `tenant:${actor.tenantId}:user:${actor.userId}`,
  });
  return actor;
}

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await limitedActor(request);
    const { templateId } = await context.params;
    const template = await updateMerchantDesignTemplate(actor, templateId, await request.json().catch(() => null));
    return Response.json({ data: template }, { headers: designTemplateHeaders });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, designTemplateHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    return designTemplateErrorResponse(error);
  }
}

/** Archives the template. `expectedVersion` is a query parameter. */
export async function DELETE(request: Request, context: Context) {
  try {
    const actor = await limitedActor(request);
    const { templateId } = await context.params;
    const expectedVersion = new URL(request.url).searchParams.get("expectedVersion");
    return Response.json(
      { data: await archiveMerchantDesignTemplate(actor, templateId, expectedVersion) },
      { headers: designTemplateHeaders },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, designTemplateHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    return designTemplateErrorResponse(error);
  }
}
