import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { DesignProjectRepositoryError, duplicateOwnedDesignProject } from "@/lib/db/design-project-repository";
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

export async function POST(_request: Request, context: RouteContext) {
  const { projectId } = await context.params;
  if (!z.string().uuid().safeParse(projectId).success) {
    return Response.json({ error: { code: "PROJECT_NOT_FOUND" } }, { status: 404, headers });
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
    const project = await duplicateOwnedDesignProject({
      tenantId: catalog.tenant.id,
      projectId,
      actor: resolved.actor,
    });
    return Response.json(
      { data: project },
      { status: 201, headers: { ...headers, location: `/design/${project.id}` } },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof DesignProjectRepositoryError) {
      return Response.json({ error: { code: error.code } }, { status: 404, headers });
    }
    console.error("design_project.duplicate_failed", error);
    return Response.json({ error: { code: "DUPLICATE_FAILED" } }, { status: 503, headers });
  }
}
