import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { claimGuestDesignProject, DesignProjectRepositoryError } from "@/lib/db/design-project-repository";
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
    if (!resolved.identity) {
      return Response.json({ error: { code: "AUTHENTICATION_REQUIRED" } }, { status: 401, headers });
    }
    if (!resolved.guestSessionId || !resolved.actor.ownerUserId) {
      return Response.json({ error: { code: "GUEST_SESSION_REQUIRED" } }, { status: 409, headers });
    }
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.designMutation,
      subject: tenantActorRateLimitSubject({
        tenantId: catalog.tenant.id,
        userId: resolved.actor.ownerUserId,
      }),
    });
    return Response.json({
      data: await claimGuestDesignProject({
        tenantId: catalog.tenant.id,
        projectId,
        guestSessionId: resolved.guestSessionId,
        ownerUserId: resolved.actor.ownerUserId,
      }),
    }, { headers });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof DesignProjectRepositoryError) {
      return Response.json({ error: { code: error.code } }, { status: 404, headers });
    }
    console.error("design_project.claim_failed", error);
    return Response.json({ error: { code: "CLAIM_FAILED" } }, { status: 503, headers });
  }
}
