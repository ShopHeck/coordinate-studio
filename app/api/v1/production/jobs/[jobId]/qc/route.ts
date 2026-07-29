import { z } from "zod";

import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { recordProductionQualityControl } from "@/lib/db/production-repository";
import { qualityControlSchema } from "@/lib/domain/production/job";
import { resolveStaffActor } from "@/lib/security/staff-access";

export async function POST(request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const { jobId } = await context.params;
    const input = qualityControlSchema.parse(await request.json());
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "production:manage");
    const job = await recordProductionQualityControl({
      tenantId: actor.tenantId,
      jobId,
      actorUserId: actor.userId,
      ...input,
    });
    return Response.json({ data: job }, { headers: productionResponseHeaders });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_QUALITY_CONTROL", message: "Complete every required quality-control field." } },
        { status: 400, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}

