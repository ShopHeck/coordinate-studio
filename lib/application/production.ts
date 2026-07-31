import "server-only";

import { getServerEnv } from "@/lib/config/env";
import { assertShopifyEntitlement } from "@/lib/application/shopify-billing";
import { attemptImmediateShopifyUsageDelivery } from "@/lib/application/shopify-billing-worker";
import {
  getProductionExportSource,
  markProductionFileFailed,
  markProductionFileStored,
  reserveProductionFile,
} from "@/lib/db/production-repository";
import { sha256Hex } from "@/lib/domain/production/checksum";
import { generateProductionSvg } from "@/lib/domain/production/svg";
import {
  PRODUCTION_EXPORT_BUCKET,
  ProductionStorageError,
  supabaseProductionFileStore,
  type ProductionFileStore,
} from "@/lib/integrations/storage/production-files";

export class ProductionExportServiceError extends Error {
  constructor(public readonly code:
    | "PRODUCTION_STORAGE_NOT_CONFIGURED"
    | "PRODUCTION_STORAGE_UNAVAILABLE"
    | "PRODUCTION_STORAGE_CONFLICT") {
    super(code);
  }
}

export async function createProductionSvgExport(input: {
  tenantId: string;
  jobId: string;
  actorUserId: string;
  expectedVersion: number;
  idempotencyKey: string;
  store?: ProductionFileStore;
}) {
  const store = input.store ?? supabaseProductionFileStore;
  if (!store.configured()) throw new ProductionExportServiceError("PRODUCTION_STORAGE_NOT_CONFIGURED");
  const source = await getProductionExportSource(input.tenantId, input.jobId);
  if (source.orderSource === "SHOPIFY" && source.storefrontConnectionId) {
    await assertShopifyEntitlement({
      tenantId: input.tenantId,
      connectionId: source.storefrontConnectionId,
      feature: "production:export",
    });
  }
  const svg = generateProductionSvg(
    source.snapshot,
    `${source.orderNumber} · ${source.productName} · approved production export`,
  );
  const bytes = new TextEncoder().encode(svg);
  const checksumSha256 = await sha256Hex(bytes);
  const fileId = crypto.randomUUID();
  const storagePath = `${input.tenantId}/${input.jobId}/${fileId}.svg`;
  const reserved = await reserveProductionFile({
    tenantId: input.tenantId,
    jobId: input.jobId,
    actorUserId: input.actorUserId,
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
    fileId,
    storageBucket: PRODUCTION_EXPORT_BUCKET,
    storagePath,
    checksumSha256,
    byteSize: bytes.byteLength,
    metadata: {
      schemaVersion: 1,
      projectId: source.snapshot.projectId,
      approvedProjectVersion: source.snapshot.projectVersion,
      templateId: source.snapshot.template.id,
      templateVersion: source.snapshot.template.version,
      contentType: "image/svg+xml",
    },
  });
  if (reserved.file.status === "READY") {
    await attemptImmediateShopifyUsageDelivery(reserved.file.id);
    return reserved.file;
  }

  try {
    await store.uploadImmutable({
      bucket: reserved.file.storageBucket,
      path: reserved.file.storagePath,
      bytes,
      contentType: "image/svg+xml",
    });
  } catch (error) {
    if (error instanceof ProductionStorageError && error.code === "PRODUCTION_STORAGE_OBJECT_EXISTS") {
      const existing = await store.download({ bucket: reserved.file.storageBucket, path: reserved.file.storagePath });
      if (await sha256Hex(existing) !== reserved.file.checksumSha256) {
        await markProductionFileFailed({
          tenantId: input.tenantId,
          fileId: reserved.file.id,
          failureCode: "STORAGE_OBJECT_CHECKSUM_MISMATCH",
        });
        throw new ProductionExportServiceError("PRODUCTION_STORAGE_CONFLICT");
      }
    } else {
      await markProductionFileFailed({
        tenantId: input.tenantId,
        fileId: reserved.file.id,
        failureCode: error instanceof ProductionStorageError ? error.code : "STORAGE_UPLOAD_FAILED",
      });
      throw new ProductionExportServiceError("PRODUCTION_STORAGE_UNAVAILABLE");
    }
  }
  const stored = await markProductionFileStored({
    tenantId: input.tenantId,
    fileId: reserved.file.id,
    actorUserId: input.actorUserId,
    usageMeterHandle: getServerEnv().SHOPIFY_EXPORT_METER_HANDLE,
  });
  await attemptImmediateShopifyUsageDelivery(stored.id);
  return stored;
}
