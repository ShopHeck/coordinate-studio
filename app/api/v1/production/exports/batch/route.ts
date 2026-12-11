import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import {
  auditProductionFileDownload,
  listReadyProductionSvgFiles,
} from "@/lib/db/production-repository";
import { sha256Hex } from "@/lib/domain/production/checksum";
import { createZipArchive, type ZipEntry } from "@/lib/domain/production/zip";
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

function csvCell(value: string | number | null | undefined) {
  const raw = String(value ?? "");
  return /[",\r\n]/.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
}

function safeFileSegment(value: string) {
  return value.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "item";
}

export async function GET(request: Request) {
  try {
    const actor = await resolveProductionActor(request, "export:generate");
    await enforceRequestRateLimit({
      policy: requestRateLimitPolicies.productionDownload,
      subject: tenantActorRateLimitSubject({
        tenantId: actor.tenantId,
        userId: actor.userId,
      }),
    });

    const readyJobs = await listReadyProductionSvgFiles(actor.tenantId);
    if (readyJobs.length === 0) {
      return Response.json(
        { error: { code: "PRODUCTION_FILE_NOT_READY", message: "No ready production SVGs are available to download." } },
        { status: 404, headers: productionResponseHeaders },
      );
    }

    const entries: ZipEntry[] = [];
    const manifestRows: string[] = [
      "Order,Status,SKU,Product,Variant,Qty,Material,WidthMm,HeightMm,Place,Coordinates,SvgFile,AdditionalAreas",
    ];
    const usedNames = new Set<string>();

    for (const item of readyJobs) {
      const { file } = item;
      const bytes = await supabaseProductionFileStore.download({
        bucket: file.storageBucket,
        path: file.storagePath,
      });
      if (bytes.byteLength !== file.byteSize || await sha256Hex(bytes) !== file.checksumSha256) {
        throw new ProductionStorageError("PRODUCTION_STORAGE_UNAVAILABLE");
      }
      await auditProductionFileDownload({
        tenantId: actor.tenantId,
        fileId: file.id,
        actorUserId: actor.userId,
      });

      const base = `${safeFileSegment(item.orderNumber)}-${safeFileSegment(item.sku)}-v${file.version}`;
      let svgName = `${base}.svg`;
      let suffix = 2;
      while (usedNames.has(svgName)) {
        svgName = `${base}-${suffix}.svg`;
        suffix += 1;
      }
      usedNames.add(svgName);
      entries.push({ name: svgName, data: bytes });

      manifestRows.push([
        item.orderNumber,
        item.status,
        item.sku,
        item.productName,
        item.variantName,
        item.quantity,
        item.materialName ?? "",
        item.snapshot?.engravingArea.widthMm ?? "",
        item.snapshot?.engravingArea.heightMm ?? "",
        item.snapshot?.placeLabel ?? "",
        item.snapshot?.formattedCoordinates ?? "",
        svgName,
        // Extra areas are extra groups in the same SVG, left to right after the primary area.
        (item.snapshot?.additionalAreas ?? [])
          .map((extra) => `${extra.name} ${extra.widthMm}x${extra.heightMm}mm`)
          .join("; "),
      ].map(csvCell).join(","));
    }

    entries.push({ name: "manifest.csv", data: `${manifestRows.join("\n")}\n` });
    const archive = createZipArchive(entries);
    const body = new Uint8Array(archive.byteLength);
    body.set(archive);
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new Response(body.buffer, {
      headers: {
        ...productionResponseHeaders,
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="coordinate-studio-batch-${dateStamp}.zip"`,
        "x-production-batch-count": String(readyJobs.length),
      },
    });
  } catch (error) {
    const accessResponse = productionAccessErrorResponse(error, productionResponseHeaders);
    if (accessResponse) return accessResponse;
    const rateLimitResponse = requestRateLimitErrorResponse(error, productionResponseHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    if (error instanceof ProductionStorageError) {
      return Response.json(
        { error: { code: error.code, message: "A private production file could not be verified for batch export." } },
        { status: 502, headers: productionResponseHeaders },
      );
    }
    return productionErrorResponse(error);
  }
}
