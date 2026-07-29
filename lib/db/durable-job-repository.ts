import "server-only";

import {
  DurableJob,
  DurableJobStatus,
  DurableJobType,
  Prisma,
  PrivacyRequestDisposition,
  PrivacyRequestStatus,
  TenantStatus,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { retryDelaySeconds, retentionScheduleKey } from "@/lib/domain/privacy/jobs";

export type LeasedDurableJob = DurableJob;

export async function enqueueScheduledRetentionJobs(now = new Date()) {
  const scheduleKey = retentionScheduleKey(now);
  const types = [
    DurableJobType.RETENTION_GUEST_DRAFTS,
    DurableJobType.RETENTION_PRODUCTION_RECORDS,
    DurableJobType.RETENTION_PRIVACY_EVIDENCE,
  ] as const;

  return withPrisma(async (prisma) => {
    const tenants = await prisma.tenant.findMany({
      where: {
        deletedAt: null,
        status: { in: [TenantStatus.TRIAL, TenantStatus.ACTIVE, TenantStatus.PAST_DUE, TenantStatus.SUSPENDED, TenantStatus.ARCHIVED] },
      },
      select: { id: true },
    });
    const jobs = tenants.flatMap(({ id: tenantId }) => types.map((type) => ({
      tenantId,
      type,
      idempotencyKey: `retention:${scheduleKey}:${tenantId}:${type}`,
      payload: { schemaVersion: 1, scheduledFor: scheduleKey },
    })));
    if (jobs.length) {
      await prisma.durableJob.createMany({ data: jobs, skipDuplicates: true });
    }
    return { tenantCount: tenants.length, scheduledJobCount: jobs.length };
  });
}

export function enqueueRetentionContinuation(job: LeasedDurableJob) {
  return withPrisma((prisma) => prisma.durableJob.upsert({
    where: { idempotencyKey: `continuation:${job.id}` },
    create: {
      tenantId: job.tenantId,
      type: job.type,
      idempotencyKey: `continuation:${job.id}`,
      payload: job.payload as Prisma.InputJsonValue,
      maxAttempts: job.maxAttempts,
    },
    update: {},
  }));
}

export async function leaseNextDurableJob(input: {
  workerId: string;
  tenantId?: string;
  now?: Date;
  leaseSeconds?: number;
}) {
  const now = input.now ?? new Date();
  const tenantId = input.tenantId ?? null;
  const leaseExpiresAt = new Date(now.getTime() + (input.leaseSeconds ?? 120) * 1_000);
  return withPrisma(async (prisma) => {
    await prisma.$executeRaw`
      UPDATE "DurableJob"
      SET
        "status" = 'DEAD_LETTER'::"DurableJobStatus",
        "lastErrorCode" = COALESCE("lastErrorCode", 'LEASE_EXHAUSTED'),
        "leaseOwner" = NULL,
        "leaseExpiresAt" = NULL,
        "completedAt" = ${now},
        "updatedAt" = ${now}
      WHERE "status" = 'RUNNING'::"DurableJobStatus"
        AND (${tenantId}::uuid IS NULL OR "tenantId" = ${tenantId}::uuid)
        AND "leaseExpiresAt" <= ${now}
        AND "attemptCount" >= "maxAttempts"
    `;
    await prisma.privacyRequest.updateMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        status: { notIn: [PrivacyRequestStatus.COMPLETED, PrivacyRequestStatus.LEGAL_HOLD] },
        jobs: { some: { status: DurableJobStatus.DEAD_LETTER } },
      },
      data: {
        status: PrivacyRequestStatus.FAILED,
        disposition: PrivacyRequestDisposition.FAILED,
        errorCode: "LEASE_EXHAUSTED",
        completedAt: null,
        version: { increment: 1 },
      },
    });

    const rows = await prisma.$queryRaw<DurableJob[]>`
      WITH candidate AS (
        SELECT "id"
        FROM "DurableJob"
        WHERE (
          ("status" IN ('QUEUED'::"DurableJobStatus", 'RETRY_WAIT'::"DurableJobStatus")
            AND "availableAt" <= ${now})
          OR
          ("status" = 'RUNNING'::"DurableJobStatus" AND "leaseExpiresAt" <= ${now})
        )
          AND (${tenantId}::uuid IS NULL OR "tenantId" = ${tenantId}::uuid)
          AND "attemptCount" < "maxAttempts"
        ORDER BY "availableAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE "DurableJob" AS job
      SET
        "status" = 'RUNNING'::"DurableJobStatus",
        "attemptCount" = job."attemptCount" + 1,
        "leaseOwner" = ${input.workerId}::uuid,
        "leaseExpiresAt" = ${leaseExpiresAt},
        "lastErrorCode" = NULL,
        "updatedAt" = ${now}
      FROM candidate
      WHERE job."id" = candidate."id"
      RETURNING job.*
    `;
    return rows[0] ?? null;
  });
}

export async function completeDurableJob(input: {
  jobId: string;
  workerId: string;
  result: Prisma.InputJsonObject;
  completedAt?: Date;
}) {
  const completedAt = input.completedAt ?? new Date();
  return withPrisma(async (prisma) => {
    const updated = await prisma.durableJob.updateMany({
      where: {
        id: input.jobId,
        status: DurableJobStatus.RUNNING,
        leaseOwner: input.workerId,
      },
      data: {
        status: DurableJobStatus.SUCCEEDED,
        result: input.result,
        leaseOwner: null,
        leaseExpiresAt: null,
        completedAt,
        lastErrorCode: null,
      },
    });
    if (updated.count !== 1) throw new Error("DURABLE_JOB_LEASE_LOST");
  });
}

export async function failDurableJob(input: {
  job: LeasedDurableJob;
  workerId: string;
  errorCode: string;
  failedAt?: Date;
}) {
  const failedAt = input.failedAt ?? new Date();
  const deadLetter = input.job.attemptCount >= input.job.maxAttempts;
  const availableAt = new Date(
    failedAt.getTime() + retryDelaySeconds(input.job.attemptCount) * 1_000,
  );
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const updated = await transaction.durableJob.updateMany({
      where: {
        id: input.job.id,
        status: DurableJobStatus.RUNNING,
        leaseOwner: input.workerId,
      },
      data: {
        status: deadLetter ? DurableJobStatus.DEAD_LETTER : DurableJobStatus.RETRY_WAIT,
        availableAt,
        leaseOwner: null,
        leaseExpiresAt: null,
        completedAt: deadLetter ? failedAt : null,
        lastErrorCode: input.errorCode,
      },
    });
    if (updated.count !== 1) throw new Error("DURABLE_JOB_LEASE_LOST");
    if (deadLetter && input.job.privacyRequestId) {
      await transaction.privacyRequest.updateMany({
        where: {
          id: input.job.privacyRequestId,
          tenantId: input.job.tenantId,
          status: { notIn: [PrivacyRequestStatus.COMPLETED, PrivacyRequestStatus.LEGAL_HOLD] },
        },
        data: {
          status: PrivacyRequestStatus.FAILED,
          disposition: PrivacyRequestDisposition.FAILED,
          errorCode: input.errorCode,
          completedAt: null,
          version: { increment: 1 },
        },
      });
    }
    return { deadLetter, availableAt };
  }));
}

export function getPrivacyJobSummary(tenantId: string, privacyRequestIds: string[]) {
  if (!privacyRequestIds.length) return Promise.resolve(new Map<string, {
    status: DurableJobStatus;
    type: DurableJobType;
    lastErrorCode: string | null;
  }[]>());
  return withPrismaRead(async (prisma) => {
    const jobs = await prisma.durableJob.findMany({
      where: { tenantId, privacyRequestId: { in: privacyRequestIds } },
      orderBy: { createdAt: "asc" },
      select: {
        privacyRequestId: true,
        status: true,
        type: true,
        lastErrorCode: true,
      },
    });
    const byRequest = new Map<string, {
      status: DurableJobStatus;
      type: DurableJobType;
      lastErrorCode: string | null;
    }[]>();
    for (const job of jobs) {
      if (!job.privacyRequestId) continue;
      const entries = byRequest.get(job.privacyRequestId) ?? [];
      entries.push({
        status: job.status,
        type: job.type,
        lastErrorCode: job.lastErrorCode,
      });
      byRequest.set(job.privacyRequestId, entries);
    }
    return byRequest;
  });
}
