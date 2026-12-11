import { z } from "zod";

import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { transitionProductionJob } from "@/lib/db/production-repository";
import { transitionProductionJobSchema } from "@/lib/domain/production/job";
import { productionAccessErrorResponse, resolveProductionActor } from "@/lib/security/production-access";

export async function PATCH(request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const { jobId } = await context.params;
    const input = transitionProductionJobSchema.parse(await request.json());
    const actor = await resolveProductionActor(request, "production:manage");
    const job = await transitionProductionJob({
      tenantId: actor.tenantId,
      jobId,
      actorUserId: actor.userId,
      ...input,
    });
    return Response.json({ data: job }, { headers: productionResponseHeaders });
  } catch (error) {
    const accessResponse = productionAccessErrorResponse(error, productionResponseHeaders);
    if (accessResponse) return accessResponse;
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_PRODUCTION_TRANSITION", message: "The production status request is invalid." } },
        { status: 400, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}
