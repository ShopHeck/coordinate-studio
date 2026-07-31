import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import {
  archiveOwnedDesignProject,
  DesignProjectRepositoryError,
  getOwnedDesignProject,
  updateOwnedDesignLocation,
} from "@/lib/db/design-project-repository";
import { updateLocationProjectSchema } from "@/lib/domain/design/project";
import { tenantActorRateLimitSubject } from "@/lib/domain/security/request-rate-limit";
import { resolveProjectActor } from "@/lib/security/project-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

const privateResponseHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};
const archiveSchema = z.object({ expectedVersion: z.number().int().positive() });
type RouteContext = { params: Promise<{ projectId: string }> };

async function projectAccess(context: RouteContext) {
  const { projectId } = await context.params;
  if (!z.string().uuid().safeParse(projectId).success) return null;
  const catalog = await getPublicCatalog();
  if (!catalog.persistent) return null;
  const resolved = await resolveProjectActor(catalog.tenant.id);
  if (!resolved.actor.ownerUserId && !resolved.actor.guestSessionId) return null;
  return {
    projectId,
    tenantId: catalog.tenant.id,
    actor: resolved.actor,
    rateLimitSubject: tenantActorRateLimitSubject({
      tenantId: catalog.tenant.id,
      userId: resolved.actor.ownerUserId,
      guestSessionId: resolved.actor.guestSessionId,
    }),
  };
}

function repositoryError(error: DesignProjectRepositoryError) {
  const status = error.code === "VERSION_CONFLICT"
    ? 409
    : error.code === "PROJECT_LOCKED"
      ? 423
      : error.code === "PRODUCT_RENDER_NOT_APPROVED"
        ? 422
      : 404;
  return Response.json({ error: { code: error.code } }, { status, headers: privateResponseHeaders });
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const access = await projectAccess(context);
    if (!access) return Response.json(
      { error: { code: "PROJECT_NOT_FOUND" } },
      { status: 404, headers: privateResponseHeaders },
    );
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.designRead,
      subject: access.rateLimitSubject,
    });
    const project = await getOwnedDesignProject(access);
    if (!project) return Response.json(
      { error: { code: "PROJECT_NOT_FOUND" } },
      { status: 404, headers: privateResponseHeaders },
    );
    return Response.json({ data: project }, { headers: privateResponseHeaders });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, privateResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    console.error("design_project.read_failed", error);
    return Response.json(
      { error: { code: "PROJECT_READ_FAILED", message: "The saved design is unavailable." } },
      { status: 503, headers: privateResponseHeaders },
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const body = updateLocationProjectSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json(
      { error: { code: "INVALID_DESIGN_PROJECT", fields: body.error.flatten().fieldErrors } },
      { status: 400, headers: privateResponseHeaders },
    );
  }

  try {
    const access = await projectAccess(context);
    if (!access) return Response.json(
      { error: { code: "PROJECT_NOT_FOUND" } },
      { status: 404, headers: privateResponseHeaders },
    );
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.designMutation,
      subject: access.rateLimitSubject,
    });
    return Response.json(
      { data: await updateOwnedDesignLocation({ ...access, project: body.data }) },
      { headers: privateResponseHeaders },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, privateResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof DesignProjectRepositoryError) return repositoryError(error);
    console.error("design_project.update_failed", error);
    return Response.json(
      { error: { code: "PROJECT_UPDATE_FAILED", message: "The saved design could not be updated." } },
      { status: 503, headers: privateResponseHeaders },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const body = archiveSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json(
      { error: { code: "INVALID_ARCHIVE_REQUEST" } },
      { status: 400, headers: privateResponseHeaders },
    );
  }
  try {
    const access = await projectAccess(context);
    if (!access) return Response.json(
      { error: { code: "PROJECT_NOT_FOUND" } },
      { status: 404, headers: privateResponseHeaders },
    );
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.designMutation,
      subject: access.rateLimitSubject,
    });
    return Response.json(
      { data: await archiveOwnedDesignProject({ ...access, expectedVersion: body.data.expectedVersion }) },
      { headers: privateResponseHeaders },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, privateResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof DesignProjectRepositoryError) return repositoryError(error);
    console.error("design_project.archive_failed", error);
    return Response.json(
      { error: { code: "PROJECT_ARCHIVE_FAILED" } },
      { status: 503, headers: privateResponseHeaders },
    );
  }
}
