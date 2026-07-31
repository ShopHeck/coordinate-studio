import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { DesignProjectRepositoryError, saveOwnedDesignPersonalization } from "@/lib/db/design-project-repository";
import { updatePersonalizationSchema } from "@/lib/domain/design/studio";
import { tenantActorRateLimitSubject } from "@/lib/domain/security/request-rate-limit";
import { resolveProjectActor } from "@/lib/security/project-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };
type RouteContext = { params: Promise<{ projectId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const [{ projectId }, body] = await Promise.all([
    context.params,
    request.json().catch(() => null),
  ]);
  const parsedProjectId = z.string().uuid().safeParse(projectId);
  const parsed = updatePersonalizationSchema.safeParse(body);
  if (!parsedProjectId.success || !parsed.success) {
    return Response.json(
      { error: { code: "INVALID_PERSONALIZATION", fields: parsed.success ? undefined : parsed.error.flatten().fieldErrors } },
      { status: 400, headers },
    );
  }
  try {
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) throw new Error("DATABASE_NOT_CONFIGURED");
    const resolved = await resolveProjectActor(catalog.tenant.id);
    if (!resolved.actor.ownerUserId && !resolved.actor.guestSessionId) {
      return Response.json({ error: { code: "PROJECT_NOT_FOUND" } }, { status: 404, headers });
    }
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.designMutation,
      subject: tenantActorRateLimitSubject({
        tenantId: catalog.tenant.id,
        userId: resolved.actor.ownerUserId,
        guestSessionId: resolved.actor.guestSessionId,
      }),
    });
    const { expectedVersion, ...personalization } = parsed.data;
    const project = await saveOwnedDesignPersonalization({
      tenantId: catalog.tenant.id,
      projectId,
      actor: resolved.actor,
      expectedVersion,
      personalization,
    });
    return Response.json({ data: project }, { headers });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof DesignProjectRepositoryError) {
      const status = error.code === "VERSION_CONFLICT" ? 409 : error.code === "PROJECT_LOCKED" ? 423 : error.code === "PRODUCT_RENDER_NOT_APPROVED" ? 422 : 404;
      return Response.json({ error: { code: error.code } }, { status, headers });
    }
    console.error("design_project.personalization_failed", error);
    return Response.json({ error: { code: "DESIGN_SAVE_FAILED" } }, { status: 503, headers });
  }
}
