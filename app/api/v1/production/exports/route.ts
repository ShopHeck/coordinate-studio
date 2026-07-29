import { z } from "zod";

import { createProductionSvgExport } from "@/lib/application/production";
import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { createProductionExportSchema } from "@/lib/domain/production/job";
import { resolveStaffActor } from "@/lib/security/staff-access";

export async function POST(request: Request) {
  try {
    const input = createProductionExportSchema.parse(await request.json());
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "export:generate");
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
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_EXPORT_REQUEST", message: "The export request is invalid." } },
        { status: 400, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}

