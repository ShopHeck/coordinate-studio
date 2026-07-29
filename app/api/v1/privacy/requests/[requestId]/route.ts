import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import {
  PrivacyRequestRepositoryError,
  resolvePrivacyRequest,
} from "@/lib/db/privacy-repository";
import { resolvePrivacyRequestSchema } from "@/lib/domain/privacy/request";
import {
  resolveStaffActor,
  StaffAccessError,
  staffAccessHttpStatus,
} from "@/lib/security/staff-access";

export const dynamic = "force-dynamic";

const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};
const paramsSchema = z.object({ requestId: z.string().uuid() }).strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ requestId: string }> },
) {
  try {
    const [{ requestId }, body, catalog] = await Promise.all([
      context.params.then((params) => paramsSchema.parse(params)),
      request.json().then((value) => resolvePrivacyRequestSchema.parse(value)),
      getPublicCatalog(),
    ]);
    const actor = await resolveStaffActor(catalog.tenant.id, "privacy:manage");
    const updated = await resolvePrivacyRequest({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      requestId,
      resolution: body,
    });
    return Response.json({ data: updated }, { headers });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return Response.json(
        { error: { code: "INVALID_PRIVACY_REQUEST_RESOLUTION" } },
        { status: 400, headers },
      );
    }
    if (error instanceof StaffAccessError) {
      return Response.json(
        { error: { code: error.code } },
        { status: staffAccessHttpStatus(error), headers },
      );
    }
    if (error instanceof PrivacyRequestRepositoryError) {
      const status = error.code === "PRIVACY_REQUEST_NOT_FOUND"
        ? 404
        : error.code === "PRIVACY_REQUEST_CONFLICT"
          ? 409
          : 422;
      return Response.json({ error: { code: error.code } }, { status, headers });
    }
    console.error("privacy_request_resolution.failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: { code: "PRIVACY_REQUEST_RESOLUTION_FAILED" } },
      { status: 503, headers },
    );
  }
}
