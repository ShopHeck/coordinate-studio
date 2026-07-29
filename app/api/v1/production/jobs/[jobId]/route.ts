import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { getProductionJob } from "@/lib/db/production-repository";
import { resolveStaffActor } from "@/lib/security/staff-access";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const { jobId } = await context.params;
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "production:read");
    const job = await getProductionJob(actor.tenantId, jobId);
    if (!job) return Response.json(
      { error: { code: "PRODUCTION_JOB_NOT_FOUND", message: "The production job was not found." } },
      { status: 404, headers: productionResponseHeaders },
    );
    return Response.json({ data: job }, { headers: productionResponseHeaders });
  } catch (error) {
    return productionErrorResponse(error);
  }
}

