import "server-only";

import {
  OrderStatus,
  ProductionFileFormat,
  ProductionFileStatus,
  ProductionJobStatus,
  Prisma,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import {
  assertProductionJobTransition,
  canGenerateProductionExport,
  type ProductionJobStatusValue,
} from "@/lib/domain/production/job";
import { approvedDesignSnapshotSchema } from "@/lib/domain/production/snapshot";

const jobInclude = {
  order: {
    select: {
      id: true,
      number: true,
      status: true,
      customerName: true,
      customerEmail: true,
      source: true,
      externalOrderLabel: true,
      fulfillmentMethod: true,
      placedAt: true,
      createdAt: true,
    },
  },
  orderItem: {
    include: {
      productVariant: { include: { product: true, material: true } },
    },
  },
  assignedTo: { select: { id: true, displayName: true, email: true } },
  machineProfile: { select: { id: true, name: true, manufacturer: true, model: true } },
  productionFiles: { orderBy: [{ format: "asc" }, { version: "desc" }] },
} as const satisfies Prisma.ProductionJobInclude;

type ProductionJobRecord = Prisma.ProductionJobGetPayload<{ include: typeof jobInclude }>;

export class ProductionRepositoryError extends Error {
  constructor(public readonly code:
    | "PRODUCTION_JOB_NOT_FOUND"
    | "PRODUCTION_ORDER_NOT_FOUND"
    | "PRODUCTION_VERSION_CONFLICT"
    | "INVALID_PRODUCTION_JOB_TRANSITION"
    | "QUALITY_CONTROL_ACTION_REQUIRED"
    | "PRODUCTION_SNAPSHOT_INVALID"
    | "PRODUCTION_EXPORT_NOT_ALLOWED"
    | "PRODUCTION_FILE_NOT_FOUND"
    | "PRODUCTION_FILE_NOT_READY"
    | "PRODUCTION_IDEMPOTENCY_CONFLICT"
    | "PRODUCTION_MACHINE_NOT_FOUND") {
    super(code);
  }
}

function snapshotSummary(value: Prisma.JsonValue) {
  const parsed = approvedDesignSnapshotSchema.safeParse(value);
  if (!parsed.success) return null;
  return {
    projectId: parsed.data.projectId,
    approvedAt: parsed.data.approvedAt,
    placeLabel: parsed.data.location.placeLabel,
    formattedCoordinates: parsed.data.location.formattedCoordinates,
    templateName: parsed.data.template.slug,
    personalization: parsed.data.personalization,
    engravingArea: parsed.data.engravingArea,
    document: parsed.data.document,
    /** Extra engraving areas, in production order after the primary area. */
    additionalAreas: (parsed.data.additionalAreas ?? []).map((extra) => ({
      name: extra.engravingArea.name,
      widthMm: extra.engravingArea.widthMm,
      heightMm: extra.engravingArea.heightMm,
      text: extra.document.elements.map((element) => element.content).join(" · "),
    })),
  };
}

function serializeJob(job: ProductionJobRecord) {
  return {
    id: job.id,
    tenantId: job.tenantId,
    status: job.status,
    version: job.version,
    estimatedDurationSec: job.estimatedDurationSec,
    actualDurationSec: job.actualDurationSec,
    internalNotes: job.internalNotes,
    qcChecklist: job.qcChecklist,
    qcFailureReason: job.qcFailureReason,
    startedAt: job.startedAt?.toISOString() ?? null,
    qcCompletedAt: job.qcCompletedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    lastTransitionAt: job.lastTransitionAt.toISOString(),
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    order: {
      id: job.order.id,
      number: job.order.number,
      status: job.order.status,
      customerName: job.order.customerName,
      customerEmail: job.order.customerEmail,
      source: job.order.source,
      externalOrderLabel: job.order.externalOrderLabel,
      fulfillmentMethod: job.order.fulfillmentMethod,
      placedAt: job.order.placedAt?.toISOString() ?? null,
      createdAt: job.order.createdAt.toISOString(),
    },
    item: {
      id: job.orderItem.id,
      productName: job.orderItem.productName,
      variantName: job.orderItem.productVariant.name,
      sku: job.orderItem.sku,
      quantity: job.orderItem.quantity,
      materialName: job.orderItem.productVariant.material?.name ?? null,
      snapshot: snapshotSummary(job.orderItem.designSnapshot),
    },
    assignedTo: job.assignedTo,
    machineProfile: job.machineProfile,
    files: job.productionFiles.map((file) => ({
      id: file.id,
      format: file.format,
      status: file.status,
      version: file.version,
      checksumSha256: file.checksumSha256,
      byteSize: file.byteSize,
      storedAt: file.storedAt?.toISOString() ?? null,
      failedAt: file.failedAt?.toISOString() ?? null,
      failureCode: file.failureCode,
      createdAt: file.createdAt.toISOString(),
    })),
  };
}

export type ProductionJobDto = ReturnType<typeof serializeJob>;

export async function createProductionJobsForPaidOrder(
  transaction: Prisma.TransactionClient,
  input: {
    tenantId: string;
    orderId: string;
    orderItems: Array<{
      id: string;
      quantity: number;
      productVariant: { product: { estimatedSetupSec: number; estimatedEngravingSec: number } };
    }>;
    eventId: string;
  },
) {
  const created = await transaction.productionJob.createMany({
    data: input.orderItems.map((item) => ({
      tenantId: input.tenantId,
      orderId: input.orderId,
      orderItemId: item.id,
      status: ProductionJobStatus.QUEUED,
      estimatedDurationSec: item.productVariant.product.estimatedSetupSec
        + item.productVariant.product.estimatedEngravingSec * item.quantity,
    })),
    skipDuplicates: true,
  });
  await transaction.order.updateMany({
    where: {
      id: input.orderId,
      tenantId: input.tenantId,
      status: { in: [OrderStatus.PENDING_PAYMENT, OrderStatus.PAID, OrderStatus.AWAITING_APPROVAL] },
    },
    data: { status: OrderStatus.READY_FOR_PRODUCTION },
  });
  if (created.count > 0) {
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        action: "PRODUCTION_JOBS_CREATED",
        entityType: "Order",
        entityId: input.orderId,
        metadata: { count: created.count, eventId: input.eventId },
      },
    });
  }
  return created.count;
}

export async function getProductionMetrics(tenantId: string) {
  return withPrismaRead(async (prisma) => {
    const grouped = await prisma.productionJob.groupBy({
      by: ["status"],
      where: { tenantId },
      _count: { _all: true },
    });
    const counts = Object.fromEntries(grouped.map((entry) => [entry.status, entry._count._all]));
    return {
      queued: (counts.QUEUED ?? 0) + (counts.NEEDS_REVIEW ?? 0),
      ready: counts.READY ?? 0,
      active: (counts.ENGRAVING ?? 0) + (counts.QUALITY_CONTROL ?? 0),
      failed: counts.FAILED ?? 0,
      completed: counts.COMPLETED ?? 0,
    };
  });
}

export async function listProductionJobs(
  tenantId: string,
  options: { status?: ProductionJobStatusValue; limit?: number } = {},
) {
  return withPrismaRead(async (prisma) => {
    const jobs = await prisma.productionJob.findMany({
      where: { tenantId, ...(options.status ? { status: options.status } : {}) },
      include: jobInclude,
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      take: Math.min(options.limit ?? 100, 100),
    });
    return jobs.map(serializeJob);
  });
}

export async function getProductionJob(tenantId: string, jobId: string) {
  return withPrismaRead(async (prisma) => {
    const job = await prisma.productionJob.findFirst({ where: { id: jobId, tenantId }, include: jobInclude });
    return job ? serializeJob(job) : null;
  });
}

export async function getProductionOrder(tenantId: string, orderId: string) {
  return withPrismaRead(async (prisma) => {
    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId, paymentStatus: "SUCCEEDED" },
      include: {
        productionJobs: { include: jobInclude, orderBy: { createdAt: "asc" } },
        items: { orderBy: { createdAt: "asc" } },
        storefrontConnection: { select: { shopDomain: true, displayName: true } },
      },
    });
    if (!order) return null;
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      paymentStatus: order.paymentStatus,
      fulfillmentMethod: order.fulfillmentMethod,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      source: order.source,
      externalOrderLabel: order.externalOrderLabel,
      storefront: order.storefrontConnection,
      totalCents: order.totalCents,
      currency: order.currency,
      placedAt: order.placedAt?.toISOString() ?? null,
      jobs: order.productionJobs.map(serializeJob),
    };
  });
}

export async function listProductionOrders(tenantId: string, limit = 100) {
  return withPrismaRead(async (prisma) => {
    const orders = await prisma.order.findMany({
      where: { tenantId, paymentStatus: "SUCCEEDED", productionJobs: { some: {} } },
      include: {
        productionJobs: { select: { id: true, status: true, version: true } },
        items: { select: { quantity: true, productName: true } },
      },
      orderBy: { placedAt: "asc" },
      take: Math.min(limit, 100),
    });
    return orders.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      customerName: order.customerName,
      fulfillmentMethod: order.fulfillmentMethod,
      placedAt: order.placedAt?.toISOString() ?? null,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      productNames: Array.from(new Set(order.items.map((item) => item.productName))),
      jobs: order.productionJobs,
    }));
  });
}

export async function listActiveMachineProfiles(tenantId: string) {
  return withPrismaRead(async (prisma) => prisma.machineProfile.findMany({
    where: { tenantId, isActive: true },
    select: { id: true, name: true, manufacturer: true, model: true, exportCapabilities: true },
    orderBy: { name: "asc" },
  }));
}

async function syncOrderProductionStatus(
  transaction: Prisma.TransactionClient,
  tenantId: string,
  orderId: string,
  nextJobStatus: ProductionJobStatus,
) {
  if (nextJobStatus === ProductionJobStatus.COMPLETED) {
    const remaining = await transaction.productionJob.count({
      where: { tenantId, orderId, status: { not: ProductionJobStatus.COMPLETED } },
    });
    if (remaining === 0) {
      await transaction.order.updateMany({
        where: { id: orderId, tenantId, paymentStatus: "SUCCEEDED" },
        data: { status: OrderStatus.COMPLETED, completedAt: new Date(), version: { increment: 1 } },
      });
      return;
    }
  }
  const activeStatuses = new Set<ProductionJobStatus>([
    ProductionJobStatus.ENGRAVING,
    ProductionJobStatus.QUALITY_CONTROL,
    ProductionJobStatus.PASSED,
    ProductionJobStatus.FAILED,
    ProductionJobStatus.COMPLETED,
  ]);
  if (activeStatuses.has(nextJobStatus)) {
    await transaction.order.updateMany({
      where: { id: orderId, tenantId, paymentStatus: "SUCCEEDED", status: { not: OrderStatus.COMPLETED } },
      data: { status: OrderStatus.IN_PRODUCTION, version: { increment: 1 } },
    });
  }
}

export async function transitionProductionJob(input: {
  tenantId: string;
  jobId: string;
  actorUserId: string;
  expectedVersion: number;
  status: ProductionJobStatusValue;
  internalNotes?: string;
  machineProfileId?: string | null;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const current = await transaction.productionJob.findFirst({ where: { id: input.jobId, tenantId: input.tenantId } });
    if (!current) throw new ProductionRepositoryError("PRODUCTION_JOB_NOT_FOUND");
    if (current.version !== input.expectedVersion) throw new ProductionRepositoryError("PRODUCTION_VERSION_CONFLICT");
    if (input.status === "PASSED") throw new ProductionRepositoryError("QUALITY_CONTROL_ACTION_REQUIRED");
    try {
      assertProductionJobTransition(current.status, input.status);
    } catch {
      throw new ProductionRepositoryError("INVALID_PRODUCTION_JOB_TRANSITION");
    }
    if (input.machineProfileId) {
      const machine = await transaction.machineProfile.findFirst({
        where: { id: input.machineProfileId, tenantId: input.tenantId, isActive: true },
      });
      if (!machine) throw new ProductionRepositoryError("PRODUCTION_MACHINE_NOT_FOUND");
    }

    const now = new Date();
    const status = input.status as ProductionJobStatus;
    const data: Prisma.ProductionJobUncheckedUpdateManyInput = {
      status,
      lastTransitionAt: now,
      version: { increment: 1 },
      ...(input.internalNotes !== undefined ? { internalNotes: input.internalNotes || null } : {}),
      ...(input.machineProfileId !== undefined ? { machineProfileId: input.machineProfileId } : {}),
    };
    if (status === ProductionJobStatus.ENGRAVING) {
      data.startedAt = now;
      data.completedAt = null;
      data.qcCompletedAt = null;
      data.actualDurationSec = null;
      data.qcChecklist = Prisma.JsonNull;
      data.qcFailureReason = null;
      if (!current.assignedToUserId) data.assignedToUserId = input.actorUserId;
    }
    if (status === ProductionJobStatus.QUALITY_CONTROL && current.startedAt) {
      data.actualDurationSec = Math.max(0, Math.round((now.getTime() - current.startedAt.getTime()) / 1_000));
    }
    if (status === ProductionJobStatus.READY && current.status === ProductionJobStatus.FAILED) {
      data.startedAt = null;
      data.completedAt = null;
      data.qcCompletedAt = null;
      data.actualDurationSec = null;
      data.qcChecklist = Prisma.JsonNull;
      data.qcFailureReason = null;
    }
    if (status === ProductionJobStatus.COMPLETED) data.completedAt = now;

    const updated = await transaction.productionJob.updateMany({
      where: { id: input.jobId, tenantId: input.tenantId, version: input.expectedVersion, status: current.status },
      data,
    });
    if (updated.count === 0) throw new ProductionRepositoryError("PRODUCTION_VERSION_CONFLICT");
    await syncOrderProductionStatus(transaction, input.tenantId, current.orderId, status);
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "PRODUCTION_JOB_TRANSITIONED",
        entityType: "ProductionJob",
        entityId: input.jobId,
        metadata: { from: current.status, to: status, version: input.expectedVersion + 1 },
      },
    });
    return serializeJob(await transaction.productionJob.findUniqueOrThrow({ where: { id: input.jobId }, include: jobInclude }));
  }, { isolationLevel: "Serializable" }));
}

export async function recordProductionQualityControl(input: {
  tenantId: string;
  jobId: string;
  actorUserId: string;
  expectedVersion: number;
  result: "PASS" | "FAIL";
  checks: { spelling: boolean; placement: boolean; finish: boolean };
  failureReason?: string;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    if (input.result === "PASS" && !Object.values(input.checks).every(Boolean)) {
      throw new ProductionRepositoryError("INVALID_PRODUCTION_JOB_TRANSITION");
    }
    if (input.result === "FAIL" && !input.failureReason?.trim()) {
      throw new ProductionRepositoryError("INVALID_PRODUCTION_JOB_TRANSITION");
    }
    const current = await transaction.productionJob.findFirst({ where: { id: input.jobId, tenantId: input.tenantId } });
    if (!current) throw new ProductionRepositoryError("PRODUCTION_JOB_NOT_FOUND");
    if (current.version !== input.expectedVersion) throw new ProductionRepositoryError("PRODUCTION_VERSION_CONFLICT");
    const next = input.result === "PASS" ? ProductionJobStatus.PASSED : ProductionJobStatus.FAILED;
    try {
      assertProductionJobTransition(current.status, next);
    } catch {
      throw new ProductionRepositoryError("INVALID_PRODUCTION_JOB_TRANSITION");
    }
    const now = new Date();
    const updated = await transaction.productionJob.updateMany({
      where: {
        id: input.jobId,
        tenantId: input.tenantId,
        version: input.expectedVersion,
        status: ProductionJobStatus.QUALITY_CONTROL,
      },
      data: {
        status: next,
        qcChecklist: input.checks,
        qcFailureReason: input.result === "FAIL" ? input.failureReason : null,
        qcCompletedAt: now,
        lastTransitionAt: now,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) throw new ProductionRepositoryError("PRODUCTION_VERSION_CONFLICT");
    await syncOrderProductionStatus(transaction, input.tenantId, current.orderId, next);
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: input.result === "PASS" ? "PRODUCTION_QC_PASSED" : "PRODUCTION_QC_FAILED",
        entityType: "ProductionJob",
        entityId: input.jobId,
        metadata: { checks: input.checks, version: input.expectedVersion + 1 },
      },
    });
    return serializeJob(await transaction.productionJob.findUniqueOrThrow({ where: { id: input.jobId }, include: jobInclude }));
  }, { isolationLevel: "Serializable" }));
}

export async function getProductionExportSource(tenantId: string, jobId: string) {
  return withPrismaRead(async (prisma) => {
    const job = await prisma.productionJob.findFirst({
      where: { id: jobId, tenantId },
      include: {
        order: {
          select: {
            number: true,
            source: true,
            storefrontConnectionId: true,
          },
        },
        orderItem: true,
      },
    });
    if (!job) throw new ProductionRepositoryError("PRODUCTION_JOB_NOT_FOUND");
    if (!canGenerateProductionExport(job.status)) {
      throw new ProductionRepositoryError("PRODUCTION_EXPORT_NOT_ALLOWED");
    }
    const snapshot = approvedDesignSnapshotSchema.safeParse(job.orderItem.designSnapshot);
    if (!snapshot.success || snapshot.data.tenantId !== tenantId) {
      throw new ProductionRepositoryError("PRODUCTION_SNAPSHOT_INVALID");
    }
    return {
      jobId: job.id,
      version: job.version,
      status: job.status,
      orderNumber: job.order.number,
      orderSource: job.order.source,
      storefrontConnectionId: job.order.storefrontConnectionId,
      productName: job.orderItem.productName,
      snapshot: snapshot.data,
    };
  });
}

export async function reserveProductionFile(input: {
  tenantId: string;
  jobId: string;
  actorUserId: string;
  expectedVersion: number;
  idempotencyKey: string;
  fileId: string;
  storageBucket: string;
  storagePath: string;
  checksumSha256: string;
  byteSize: number;
  metadata: Prisma.InputJsonValue;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const existing = await transaction.productionFile.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) {
      if (
        existing.tenantId !== input.tenantId
        || existing.productionJobId !== input.jobId
        || existing.checksumSha256 !== input.checksumSha256
      ) {
        throw new ProductionRepositoryError("PRODUCTION_IDEMPOTENCY_CONFLICT");
      }
      return { file: existing, reused: true };
    }
    const job = await transaction.productionJob.findFirst({ where: { id: input.jobId, tenantId: input.tenantId } });
    if (!job) throw new ProductionRepositoryError("PRODUCTION_JOB_NOT_FOUND");
    if (job.version !== input.expectedVersion) throw new ProductionRepositoryError("PRODUCTION_VERSION_CONFLICT");
    if (!canGenerateProductionExport(job.status)) {
      throw new ProductionRepositoryError("PRODUCTION_EXPORT_NOT_ALLOWED");
    }
    const latest = await transaction.productionFile.aggregate({
      where: { productionJobId: input.jobId, format: ProductionFileFormat.SVG },
      _max: { version: true },
    });
    const nextVersion = (latest._max.version ?? 0) + 1;
    const updated = await transaction.productionJob.updateMany({
      where: { id: input.jobId, tenantId: input.tenantId, version: input.expectedVersion },
      data: { version: { increment: 1 } },
    });
    if (updated.count === 0) throw new ProductionRepositoryError("PRODUCTION_VERSION_CONFLICT");
    const file = await transaction.productionFile.create({
      data: {
        id: input.fileId,
        tenantId: input.tenantId,
        productionJobId: input.jobId,
        idempotencyKey: input.idempotencyKey,
        format: ProductionFileFormat.SVG,
        status: ProductionFileStatus.PENDING,
        version: nextVersion,
        storageBucket: input.storageBucket,
        storagePath: input.storagePath,
        checksumSha256: input.checksumSha256,
        byteSize: input.byteSize,
        metadata: input.metadata,
      },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "PRODUCTION_EXPORT_RESERVED",
        entityType: "ProductionFile",
        entityId: file.id,
        metadata: { jobId: input.jobId, format: "SVG", version: nextVersion, checksumSha256: input.checksumSha256 },
      },
    });
    return { file, reused: false };
  }, { isolationLevel: "Serializable" }));
}

export async function markProductionFileStored(input: {
  tenantId: string;
  fileId: string;
  actorUserId: string;
  usageMeterHandle: string;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const file = await transaction.productionFile.findFirst({
      where: { id: input.fileId, tenantId: input.tenantId },
      include: {
        productionJob: {
          select: {
            order: {
              select: {
                source: true,
                storefrontConnectionId: true,
              },
            },
          },
        },
      },
    });
    if (!file) throw new ProductionRepositoryError("PRODUCTION_FILE_NOT_FOUND");
    if (file.status !== ProductionFileStatus.READY) {
      await transaction.productionFile.update({
        where: { id: file.id },
        data: { status: ProductionFileStatus.READY, storedAt: new Date(), failedAt: null, failureCode: null },
      });
      await transaction.auditLog.create({
        data: {
          tenantId: input.tenantId,
          actorUserId: input.actorUserId,
          action: "PRODUCTION_EXPORT_STORED",
          entityType: "ProductionFile",
          entityId: file.id,
          metadata: { jobId: file.productionJobId, checksumSha256: file.checksumSha256 },
        },
      });
    }
    const connectionId = file.productionJob.order.storefrontConnectionId;
    if (file.productionJob.order.source === "SHOPIFY" && connectionId) {
      const usageEvent = await transaction.shopifyUsageEvent.upsert({
        where: {
          productionFileId_meterHandle: {
            productionFileId: file.id,
            meterHandle: input.usageMeterHandle,
          },
        },
        update: {},
        create: {
          tenantId: input.tenantId,
          storefrontConnectionId: connectionId,
          productionFileId: file.id,
          meterHandle: input.usageMeterHandle,
          idempotencyKey: `shopify-production-export:${file.id}:${input.usageMeterHandle}`,
        },
      });
      await transaction.auditLog.create({
        data: {
          tenantId: input.tenantId,
          actorUserId: input.actorUserId,
          action: "SHOPIFY_USAGE_EVENT_RECORDED",
          entityType: "ShopifyUsageEvent",
          entityId: usageEvent.id,
          metadata: {
            productionFileId: file.id,
            meterHandle: input.usageMeterHandle,
            status: usageEvent.status,
          },
        },
      });
    }
    return transaction.productionFile.findUniqueOrThrow({ where: { id: file.id } });
  }));
}

export async function markProductionFileFailed(input: {
  tenantId: string;
  fileId: string;
  failureCode: string;
}) {
  return withPrisma(async (prisma) => prisma.productionFile.updateMany({
    where: { id: input.fileId, tenantId: input.tenantId, status: { not: ProductionFileStatus.READY } },
    data: { status: ProductionFileStatus.FAILED, failedAt: new Date(), failureCode: input.failureCode.slice(0, 120) },
  }));
}

export async function getReadyProductionFile(tenantId: string, fileId: string) {
  return withPrismaRead(async (prisma) => {
    const file = await prisma.productionFile.findFirst({
      where: { id: fileId, tenantId },
      include: { productionJob: { include: { order: { select: { number: true } } } } },
    });
    if (!file) throw new ProductionRepositoryError("PRODUCTION_FILE_NOT_FOUND");
    if (file.status !== ProductionFileStatus.READY) {
      throw new ProductionRepositoryError("PRODUCTION_FILE_NOT_READY");
    }
    return file;
  });
}

export async function auditProductionFileDownload(input: {
  tenantId: string;
  fileId: string;
  actorUserId: string;
}) {
  return withPrisma(async (prisma) => prisma.auditLog.create({
    data: {
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      action: "PRODUCTION_EXPORT_DOWNLOADED",
      entityType: "ProductionFile",
      entityId: input.fileId,
    },
  }));
}

export async function listReadyProductionSvgFiles(tenantId: string) {
  return withPrismaRead(async (prisma) => {
    const jobs = await prisma.productionJob.findMany({
      where: {
        tenantId,
        status: { not: ProductionJobStatus.CANCELLED },
        productionFiles: {
          some: {
            status: ProductionFileStatus.READY,
            format: ProductionFileFormat.SVG,
          },
        },
      },
      include: {
        order: { select: { number: true, externalOrderLabel: true } },
        orderItem: {
          include: {
            productVariant: { include: { material: { select: { name: true } } } },
          },
        },
        productionFiles: {
          where: {
            status: ProductionFileStatus.READY,
            format: ProductionFileFormat.SVG,
          },
          orderBy: { version: "desc" },
          take: 1,
        },
      },
      orderBy: [{ createdAt: "asc" }],
      take: 100,
    });

    return jobs
      .filter((job) => job.productionFiles[0])
      .map((job) => ({
        jobId: job.id,
        status: job.status,
        orderNumber: job.order.number,
        externalOrderLabel: job.order.externalOrderLabel,
        productName: job.orderItem.productName,
        variantName: job.orderItem.productVariant.name,
        sku: job.orderItem.sku,
        quantity: job.orderItem.quantity,
        materialName: job.orderItem.productVariant.material?.name ?? null,
        snapshot: snapshotSummary(job.orderItem.designSnapshot),
        file: job.productionFiles[0],
      }));
  });
}

export async function listProductionAudit(tenantId: string, entityIds: string[]) {
  if (entityIds.length === 0) return [];
  return withPrismaRead(async (prisma) => prisma.auditLog.findMany({
    where: { tenantId, entityId: { in: entityIds } },
    select: {
      id: true,
      action: true,
      entityType: true,
      entityId: true,
      metadata: true,
      createdAt: true,
      actor: { select: { displayName: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  }));
}
