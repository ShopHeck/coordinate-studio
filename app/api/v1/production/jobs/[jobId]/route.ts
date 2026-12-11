import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getProductionJob } from "@/lib/db/production-repository";
import { productionAccessErrorResponse, resolveProductionActor } from "@/lib/security/production-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const { jobId } = await context.params;
    const actor = await resolveProductionActor(request, "production:read");
    const job = await getProductionJob(actor.tenantId, jobId);
    if (!job) return Response.json(
      { error: { code: "PRODUCTION_JOB_NOT_FOUND", message: "The production job was not found." } },
      { status: 404, headers: productionResponseHeaders },
    );
    return Response.json({ data: job }, { headers: productionResponseHeaders });
  } catch (error) {
    const accessResponse = productionAccessErrorResponse(error, productionResponseHeaders);
    if (accessResponse) return accessResponse;
    return productionErrorResponse(error);
  }
}
