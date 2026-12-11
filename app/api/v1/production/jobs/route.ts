import { z } from "zod";

import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { listProductionJobs } from "@/lib/db/production-repository";
import { productionJobStatusSchema } from "@/lib/domain/production/job";
import { productionAccessErrorResponse, resolveProductionActor } from "@/lib/security/production-access";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: productionJobStatusSchema.optional(),
}).strict();

export async function GET(request: Request) {
  try {
    const actor = await resolveProductionActor(request, "production:read");
    const url = new URL(request.url);
    const query = querySchema.parse({ status: url.searchParams.get("status") || undefined });
    const jobs = await listProductionJobs(actor.tenantId, query);
    return Response.json({ data: jobs }, { headers: productionResponseHeaders });
  } catch (error) {
    const accessResponse = productionAccessErrorResponse(error, productionResponseHeaders);
    if (accessResponse) return accessResponse;
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_PRODUCTION_FILTER", message: "The production filter is invalid." } },
        { status: 400, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}
