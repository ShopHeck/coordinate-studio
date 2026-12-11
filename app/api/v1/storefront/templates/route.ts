import {
  createMerchantDesignTemplate,
  designTemplateErrorResponse,
  designTemplateHeaders,
  readDesignTemplates,
} from "@/lib/application/design-templates";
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
    return Response.json({ data: await readDesignTemplates(actor) }, { headers: designTemplateHeaders });
  } catch (error) {
    return designTemplateErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.storefrontConfiguration,
      subject: `tenant:${actor.tenantId}:user:${actor.userId}`,
    });
    const template = await createMerchantDesignTemplate(actor, await request.json().catch(() => null));
    return Response.json({ data: template }, { status: 201, headers: designTemplateHeaders });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, designTemplateHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    return designTemplateErrorResponse(error);
  }
}
