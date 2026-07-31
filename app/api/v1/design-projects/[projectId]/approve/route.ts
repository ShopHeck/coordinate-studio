import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { approveOwnedDesignProject, DesignProjectRepositoryError } from "@/lib/db/design-project-repository";
import { approvalSchema } from "@/lib/domain/design/studio";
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

export async function POST(request: Request, context: RouteContext) {
  const [{ projectId }, body] = await Promise.all([context.params, request.json().catch(() => null)]);
  const parsed = approvalSchema.safeParse(body);
  if (!z.string().uuid().safeParse(projectId).success || !parsed.success) {
    return Response.json({ error: { code: "APPROVAL_CONFIRMATION_REQUIRED" } }, { status: 400, headers });
  }
  try {
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) throw new Error("DATABASE_NOT_CONFIGURED");
    const resolved = await resolveProjectActor(catalog.tenant.id);
    if (!resolved.actor.ownerUserId && !resolved.actor.guestSessionId) {
      return Response.json({ error: { code: "PROJECT_NOT_FOUND" } }, { status: 404, headers });
    }
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.designApproval,
      subject: tenantActorRateLimitSubject({
        tenantId: catalog.tenant.id,
        userId: resolved.actor.ownerUserId,
        guestSessionId: resolved.actor.guestSessionId,
      }),
    });
    const project = await approveOwnedDesignProject({
      tenantId: catalog.tenant.id,
      projectId,
      actor: resolved.actor,
      expectedVersion: parsed.data.expectedVersion,
    });
    return Response.json({ data: project }, { headers });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof DesignProjectRepositoryError) {
      const status = error.code === "VERSION_CONFLICT" ? 409 : error.code === "SAFE_AREA_VIOLATION" || error.code === "PRODUCT_RENDER_NOT_APPROVED" ? 422 : error.code === "PROJECT_LOCKED" ? 423 : 404;
      return Response.json({ error: { code: error.code } }, { status, headers });
    }
    console.error("design_project.approval_failed", error);
    return Response.json({ error: { code: "APPROVAL_FAILED" } }, { status: 503, headers });
  }
}
