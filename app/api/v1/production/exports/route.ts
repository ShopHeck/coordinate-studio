import { z } from "zod";

import { createProductionSvgExport } from "@/lib/application/production";
import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { createProductionExportSchema } from "@/lib/domain/production/job";
import { productionAccessErrorResponse, resolveProductionActor } from "@/lib/security/production-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export async function POST(request: Request) {
  try {
    const actor = await resolveProductionActor(request, "export:generate");
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.productionExport,
      subject: `tenant:${actor.tenantId}`,
    });
    const input = createProductionExportSchema.parse(await request.json());
    const file = await createProductionSvgExport({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      ...input,
    });
    return Response.json({
      data: {
        id: file.id,
        jobId: file.productionJobId,
        format: file.format,
        status: file.status,
        version: file.version,
        checksumSha256: file.checksumSha256,
        byteSize: file.byteSize,
        downloadUrl: `/api/v1/production/files/${file.id}/download`,
      },
    }, { status: 201, headers: productionResponseHeaders });
  } catch (error) {
    const accessResponse = productionAccessErrorResponse(error, productionResponseHeaders);
    if (accessResponse) return accessResponse;
    const rateLimitResponse = requestRateLimitErrorResponse(error, productionResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_EXPORT_REQUEST", message: "The export request is invalid." } },
        { status: 400, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}
