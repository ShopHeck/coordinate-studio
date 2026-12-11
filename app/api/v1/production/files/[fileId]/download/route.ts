import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import {
  auditProductionFileDownload,
  getReadyProductionFile,
} from "@/lib/db/production-repository";
import { sha256Hex } from "@/lib/domain/production/checksum";
import { tenantActorRateLimitSubject } from "@/lib/domain/security/request-rate-limit";
import {
  ProductionStorageError,
  supabaseProductionFileStore,
} from "@/lib/integrations/storage/production-files";
import { productionAccessErrorResponse, resolveProductionActor } from "@/lib/security/production-access";
import {
  enforceRequestRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }) {
  try {
    const { fileId } = await context.params;
    const actor = await resolveProductionActor(request, "export:generate");
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.productionDownload,
      subject: tenantActorRateLimitSubject({
        tenantId: actor.tenantId,
        userId: actor.userId,
      }),
    });
    const file = await getReadyProductionFile(actor.tenantId, fileId);
    const bytes = await supabaseProductionFileStore.download({ bucket: file.storageBucket, path: file.storagePath });
    if (bytes.byteLength !== file.byteSize || await sha256Hex(bytes) !== file.checksumSha256) {
      throw new ProductionStorageError("PRODUCTION_STORAGE_UNAVAILABLE");
    }
    await auditProductionFileDownload({ tenantId: actor.tenantId, fileId: file.id, actorUserId: actor.userId });
    const filename = `${file.productionJob.order.number}-production-v${file.version}.svg`
      .replace(/[^a-z0-9._-]+/gi, "-")
      .slice(0, 120);
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new Response(body.buffer, {
      headers: {
        ...productionResponseHeaders,
        "content-type": "image/svg+xml; charset=utf-8",
        "content-disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const accessResponse = productionAccessErrorResponse(error, productionResponseHeaders);
    if (accessResponse) return accessResponse;
    const rateLimitResponse = requestRateLimitErrorResponse(error, productionResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof ProductionStorageError) {
      return Response.json(
        { error: { code: error.code, message: "The private production file is unavailable." } },
        { status: 502, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}
