import "server-only";

import { DurableJobType, Prisma } from "@prisma/client";

import {
  completeDurableJob,
  enqueueRetentionContinuation,
  enqueueScheduledRetentionJobs,
  failDurableJob,
  leaseNextDurableJob,
  type LeasedDurableJob,
} from "@/lib/db/durable-job-repository";
import {
  finalizeExpiredProductionRecords,
  finalizeStorefrontMediaPurge,
  loadExpiredPrivacyArtifacts,
  loadExpiredProductionRecords,
  loadPrivacyExportData,
  loadStorefrontMediaPurge,
  markPrivacyArtifactsDeleted,
  purgeExpiredGuestDrafts,
  purgeExpiredPrivacyEvidence,
  recordPrivacyArtifact,
} from "@/lib/db/privacy-worker-repository";
import { deleteExpiredRateLimitBuckets } from "@/lib/db/request-rate-limit-repository";
import {
  evidenceCutoff,
  GUEST_DRAFT_RETENTION_DAYS,
  privacyExportPayloadSchema,
  PRIVACY_EXPORT_RETENTION_DAYS,
  PRODUCTION_RECORD_RETENTION_DAYS,
  retentionCutoff,
  retentionPayloadSchema,
  storefrontMediaPurgePayloadSchema,
} from "@/lib/domain/privacy/jobs";
import { sha256Hex } from "@/lib/domain/production/checksum";
import {
  PrivacyArtifactStorageError,
  type PrivacyArtifactStore,
  supabasePrivacyArtifactStore,
} from "@/lib/integrations/storage/privacy-artifacts";
import {
  type DeletableProductionFileStore,
  ProductionStorageError,
  supabaseProductionFileStore,
} from "@/lib/integrations/storage/production-files";
import {
  removeStorefrontMedia,
  StorefrontMediaError,
} from "@/lib/integrations/storage/storefront-media";
import { sendOperationsAlert } from "@/lib/integrations/operations/alert-webhook";

export type WorkerDependencies = {
  artifactStore: PrivacyArtifactStore;
  productionStore: DeletableProductionFileStore;
  removeMedia(paths: string[]): Promise<void>;
};

const defaultDependencies: WorkerDependencies = {
  artifactStore: supabasePrivacyArtifactStore,
  productionStore: supabaseProductionFileStore,
  removeMedia: removeStorefrontMedia,
};

function safeErrorCode(error: unknown) {
  if (
    error instanceof PrivacyArtifactStorageError
    || error instanceof ProductionStorageError
    || error instanceof StorefrontMediaError
  ) {
    return error.code;
  }
  if (error instanceof Error && /^[A-Z][A-Z0-9_]{2,80}$/.test(error.message)) {
    return error.message;
  }
  return "PRIVACY_WORKER_FAILED";
}

async function processExport(
  job: LeasedDurableJob,
  dependencies: WorkerDependencies,
) {
  if (!job.privacyRequestId) throw new Error("PRIVACY_EXPORT_REQUEST_NOT_FOUND");
  const payload = privacyExportPayloadSchema.parse(job.payload);
  const loaded = await loadPrivacyExportData({
    tenantId: job.tenantId,
    privacyRequestId: job.privacyRequestId,
    orderIds: payload.orderIds,
    generatedAt: job.createdAt,
  });
  if (loaded.existing) {
    return {
      artifactId: loaded.existing.id,
      byteSize: loaded.existing.byteSize,
      reused: true,
    } satisfies Prisma.InputJsonObject;
  }
  if (!loaded.artifact) throw new Error("PRIVACY_EXPORT_BUILD_FAILED");
  const bytes = new TextEncoder().encode(`${JSON.stringify(loaded.artifact, null, 2)}\n`);
  const checksum = await sha256Hex(bytes);
  const path = `${job.tenantId}/${job.privacyRequestId}/${checksum}.json`;
  try {
    await dependencies.artifactStore.uploadImmutable({ path, bytes });
  } catch (error) {
    if (!(error instanceof PrivacyArtifactStorageError)
      || error.code !== "PRIVACY_STORAGE_OBJECT_EXISTS") throw error;
    const existingBytes = await dependencies.artifactStore.download({ path });
    if (
      existingBytes.byteLength !== bytes.byteLength
      || await sha256Hex(existingBytes) !== checksum
    ) {
      throw new Error("PRIVACY_EXPORT_EXISTING_OBJECT_MISMATCH");
    }
  }
  const artifact = await recordPrivacyArtifact({
    tenantId: job.tenantId,
    privacyRequestId: job.privacyRequestId,
    storagePath: path,
    checksumSha256: checksum,
    byteSize: bytes.byteLength,
    expiresAt: new Date(
      job.createdAt.getTime() + PRIVACY_EXPORT_RETENTION_DAYS * 24 * 60 * 60 * 1_000,
    ),
  });
  return {
    artifactId: artifact.id,
    byteSize: artifact.byteSize,
    reused: false,
  } satisfies Prisma.InputJsonObject;
}

async function processMediaPurge(
  job: LeasedDurableJob,
  dependencies: WorkerDependencies,
  now: Date,
) {
  if (!job.privacyRequestId) throw new Error("MEDIA_PURGE_REQUEST_NOT_FOUND");
  const payload = storefrontMediaPurgePayloadSchema.parse(job.payload);
  if (job.storefrontConnectionId !== payload.connectionId) {
    throw new Error("MEDIA_PURGE_CONNECTION_MISMATCH");
  }
  const purge = await loadStorefrontMediaPurge({
    tenantId: job.tenantId,
    privacyRequestId: job.privacyRequestId,
    connectionId: payload.connectionId,
  });
  if (purge.storagePaths.length) await dependencies.removeMedia(purge.storagePaths);
  const counts = await finalizeStorefrontMediaPurge({
    tenantId: job.tenantId,
    privacyRequestId: job.privacyRequestId,
    connectionId: payload.connectionId,
    publicUrls: purge.publicUrls,
    purgedAt: now,
  });
  return {
    storageObjectsPurged: purge.storagePaths.length,
    ...counts,
  } satisfies Prisma.InputJsonObject;
}

async function processGuestRetention(job: LeasedDurableJob, now: Date) {
  retentionPayloadSchema.parse(job.payload);
  const result = await purgeExpiredGuestDrafts({
    tenantId: job.tenantId,
    cutoff: retentionCutoff(now, GUEST_DRAFT_RETENTION_DAYS),
    now,
  });
  return {
    ...result,
    hasMore: result.cartsDeleted === 250 || result.projectsDeleted === 250,
  };
}

async function processProductionRetention(
  job: LeasedDurableJob,
  dependencies: WorkerDependencies,
  now: Date,
) {
  retentionPayloadSchema.parse(job.payload);
  const loaded = await loadExpiredProductionRecords({
    tenantId: job.tenantId,
    cutoff: retentionCutoff(now, PRODUCTION_RECORD_RETENTION_DAYS),
  });
  if (loaded.legalHold) return { legalHold: true, orders: 0, items: 0 };
  const byBucket = new Map<string, string[]>();
  for (const order of loaded.orders) {
    for (const item of order.items) {
      for (const file of item.productionJob?.productionFiles ?? []) {
        const paths = byBucket.get(file.storageBucket) ?? [];
        paths.push(file.storagePath);
        byBucket.set(file.storageBucket, paths);
      }
    }
  }
  for (const [bucket, paths] of byBucket) {
    await dependencies.productionStore.remove({ bucket, paths });
  }
  const result = await finalizeExpiredProductionRecords({
    tenantId: job.tenantId,
    orderIds: loaded.orders.map(({ id }) => id),
    purgedAt: now,
  });
  return {
    legalHold: false,
    storageObjectsPurged: [...byBucket.values()].reduce((total, paths) => total + paths.length, 0),
    ...result,
    hasMore: loaded.orders.length === 25,
  };
}

async function processEvidenceRetention(
  job: LeasedDurableJob,
  dependencies: WorkerDependencies,
  now: Date,
) {
  retentionPayloadSchema.parse(job.payload);
  const artifacts = await loadExpiredPrivacyArtifacts({ tenantId: job.tenantId, now });
  if (artifacts.length) {
    await dependencies.artifactStore.remove({
      paths: artifacts.map(({ storagePath }) => storagePath),
    });
    await markPrivacyArtifactsDeleted({
      tenantId: job.tenantId,
      artifactIds: artifacts.map(({ id }) => id),
      deletedAt: now,
    });
  }
  const result = await purgeExpiredPrivacyEvidence({
    tenantId: job.tenantId,
    cutoff: evidenceCutoff(now),
  });
  return {
    artifactsDeleted: artifacts.length,
    ...result,
    hasMore: artifacts.length === 250 || result.requests === 250,
  };
}

export async function processLeasedPrivacyJob(
  job: LeasedDurableJob,
  dependencies: WorkerDependencies = defaultDependencies,
  now = new Date(),
) {
  switch (job.type) {
    case DurableJobType.PRIVACY_EXPORT:
      return processExport(job, dependencies);
    case DurableJobType.STOREFRONT_MEDIA_PURGE:
      return processMediaPurge(job, dependencies, now);
    case DurableJobType.RETENTION_GUEST_DRAFTS:
      return processGuestRetention(job, now);
    case DurableJobType.RETENTION_PRODUCTION_RECORDS:
      return processProductionRetention(job, dependencies, now);
    case DurableJobType.RETENTION_PRIVACY_EVIDENCE:
      return processEvidenceRetention(job, dependencies, now);
  }
}

export async function runPrivacyWorkerBatch(input?: {
  maxJobs?: number;
  deadlineMs?: number;
  now?: Date;
}) {
  const startedAt = Date.now();
  const now = input?.now ?? new Date();
  const workerId = crypto.randomUUID();
  const expiredRateLimitBucketsDeleted = await deleteExpiredRateLimitBuckets(now);
  const scheduled = await enqueueScheduledRetentionJobs(now);
  let succeeded = 0;
  let failed = 0;
  let deadLettered = 0;
  const maxJobs = input?.maxJobs ?? 8;
  const deadlineMs = input?.deadlineMs ?? 45_000;
  for (let index = 0; index < maxJobs && Date.now() - startedAt < deadlineMs; index += 1) {
    const job = await leaseNextDurableJob({ workerId });
    if (!job) break;
    try {
      const result = await processLeasedPrivacyJob(job, defaultDependencies, new Date());
      if (
        job.type !== DurableJobType.PRIVACY_EXPORT
        && job.type !== DurableJobType.STOREFRONT_MEDIA_PURGE
        && "hasMore" in result
        && result.hasMore
      ) {
        await enqueueRetentionContinuation(job);
      }
      await completeDurableJob({
        jobId: job.id,
        workerId,
        result: result as Prisma.InputJsonObject,
      });
      succeeded += 1;
    } catch (error) {
      const failure = await failDurableJob({
        job,
        workerId,
        errorCode: safeErrorCode(error),
      });
      failed += 1;
      if (failure.deadLetter) deadLettered += 1;
      console.error("privacy_worker.job_failed", {
        jobId: job.id,
        type: job.type,
        errorCode: safeErrorCode(error),
      });
    }
  }
  const result = {
    scheduled,
    expiredRateLimitBucketsDeleted,
    processed: succeeded + failed,
    succeeded,
    failed,
    deadLettered,
  };
  if (failed > 0) {
    const alert = await sendOperationsAlert({
      severity: deadLettered > 0 ? "critical" : "warning",
      code: "PRIVACY_WORKER_ATTENTION",
      metrics: { failed, deadLettered },
    });
    if (alert.configured && !alert.delivered) {
      console.error("privacy_worker.alert_delivery_failed", {
        errorCode: "OPERATIONS_ALERT_DELIVERY_FAILED",
      });
    }
  }
  return result;
}
