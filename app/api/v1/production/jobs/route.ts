import { z } from "zod";

import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { listProductionJobs } from "@/lib/db/production-repository";
import { productionJobStatusSchema } from "@/lib/domain/production/job";
import { resolveStaffActor } from "@/lib/security/staff-access";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: productionJobStatusSchema.optional(),
}).strict();

export async function GET(request: Request) {
  try {
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "production:read");
    const url = new URL(request.url);
    const query = querySchema.parse({ status: url.searchParams.get("status") || undefined });
    const jobs = await listProductionJobs(actor.tenantId, query);
    return Response.json({ data: jobs }, { headers: productionResponseHeaders });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_PRODUCTION_FILTER", message: "The production filter is invalid." } },
        { status: 400, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}

