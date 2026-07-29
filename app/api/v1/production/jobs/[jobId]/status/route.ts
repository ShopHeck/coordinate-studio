import { z } from "zod";

import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { transitionProductionJob } from "@/lib/db/production-repository";
import { transitionProductionJobSchema } from "@/lib/domain/production/job";
import { resolveStaffActor } from "@/lib/security/staff-access";

export async function PATCH(request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const { jobId } = await context.params;
    const input = transitionProductionJobSchema.parse(await request.json());
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "production:manage");
    const job = await transitionProductionJob({
      tenantId: actor.tenantId,
      jobId,
      actorUserId: actor.userId,
      ...input,
    });
    return Response.json({ data: job }, { headers: productionResponseHeaders });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_PRODUCTION_TRANSITION", message: "The production status request is invalid." } },
        { status: 400, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}

