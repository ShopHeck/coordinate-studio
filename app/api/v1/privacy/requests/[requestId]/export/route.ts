import { z } from "zod";

import { getPublicCatalog } from "@/lib/db/catalog-repository";
import {
  loadPrivacyArtifactForDownload,
  recordPrivacyArtifactDownload,
} from "@/lib/db/privacy-worker-repository";
import { sha256Hex } from "@/lib/domain/production/checksum";
import {
  PrivacyArtifactStorageError,
  supabasePrivacyArtifactStore,
} from "@/lib/integrations/storage/privacy-artifacts";
import {
  resolveStaffActor,
  StaffAccessError,
  staffAccessHttpStatus,
} from "@/lib/security/staff-access";

export const dynamic = "force-dynamic";

const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};
const paramsSchema = z.object({ requestId: z.string().uuid() }).strict();

export async function GET(
  _request: Request,
  context: { params: Promise<{ requestId: string }> },
) {
  try {
    const [{ requestId }, catalog] = await Promise.all([
      context.params.then((params) => paramsSchema.parse(params)),
      getPublicCatalog(),
    ]);
    const actor = await resolveStaffActor(catalog.tenant.id, "privacy:manage");
    const artifact = await loadPrivacyArtifactForDownload({
      tenantId: actor.tenantId,
      requestId,
    });
    if (!artifact) {
      return Response.json(
        { error: { code: "PRIVACY_EXPORT_NOT_FOUND" } },
        { status: 404, headers },
      );
    }
    const bytes = await supabasePrivacyArtifactStore.download({ path: artifact.storagePath });
    if (
      bytes.byteLength !== artifact.byteSize
      || await sha256Hex(bytes) !== artifact.checksumSha256
    ) {
      throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_UNAVAILABLE");
    }
    await recordPrivacyArtifactDownload({
      tenantId: actor.tenantId,
      requestId,
      actorUserId: actor.userId,
    });
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new Response(body.buffer, {
      headers: {
        ...headers,
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="coordinate-studio-privacy-${requestId}.json"`,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: { code: "INVALID_PRIVACY_REQUEST_ID" } },
        { status: 400, headers },
      );
    }
    if (error instanceof StaffAccessError) {
      return Response.json(
        { error: { code: error.code } },
        { status: staffAccessHttpStatus(error), headers },
      );
    }
    if (error instanceof PrivacyArtifactStorageError) {
      return Response.json(
        { error: { code: error.code } },
        { status: 502, headers },
      );
    }
    console.error("privacy_export_download.failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: { code: "PRIVACY_EXPORT_DOWNLOAD_FAILED" } },
      { status: 503, headers },
    );
  }
}
