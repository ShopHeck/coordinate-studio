import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import type { ProductionFileStore } from "@/lib/integrations/storage/production-files";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the Sprint 5 production flow.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const runId = crypto.randomUUID();
const operatorId = crypto.randomUUID();
const orderId = crypto.randomUUID();
const orderItemId = crypto.randomUUID();

const [production, application, staffRepository, storageModule] = await Promise.all([
  import("@/lib/db/production-repository"),
  import("@/lib/application/production"),
  import("@/lib/db/staff-repository"),
  import("@/lib/integrations/storage/production-files"),
]);

class MemoryProductionStore implements ProductionFileStore {
  objects = new Map<string, Uint8Array>();
  uploads = 0;

  configured() { return true; }

  async uploadImmutable(input: { bucket: string; path: string; bytes: Uint8Array }) {
    const key = `${input.bucket}/${input.path}`;
    if (this.objects.has(key)) {
      throw new storageModule.ProductionStorageError("PRODUCTION_STORAGE_OBJECT_EXISTS");
    }
    this.uploads += 1;
    this.objects.set(key, input.bytes.slice());
  }

  async download(input: { bucket: string; path: string }) {
    const value = this.objects.get(`${input.bucket}/${input.path}`);
    if (!value) throw new storageModule.ProductionStorageError("PRODUCTION_STORAGE_OBJECT_NOT_FOUND");
    return value.slice();
  }
}

try {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "coordinate-studio-demo" } });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { product: { tenantId: tenant.id, slug: "bar-pendant" }, isActive: true },
    include: {
      product: true,
      engravingAreas: { take: 1 },
    },
  });
  const template = await prisma.designTemplate.findFirstOrThrow({
    where: { tenantId: tenant.id, slug: "coordinates-with-names", version: 1 },
  });
  const area = variant.engravingAreas[0];
  assert.ok(area);

  await prisma.user.create({
    data: { id: operatorId, email: `sprint5-${runId}@example.invalid`, displayName: "Sprint 5 Operator" },
  });
  await prisma.tenantMembership.create({
    data: {
      tenantId: tenant.id,
      userId: operatorId,
      role: "PRODUCTION_OPERATOR",
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });
  const membership = await staffRepository.getActiveStaffMembership(tenant.id, operatorId);
  assert.equal(membership?.role, "PRODUCTION_OPERATOR");

  const engravingArea = {
    id: area.id,
    name: area.name,
    widthMm: area.widthMm.toNumber(),
    heightMm: area.heightMm.toNumber(),
    marginTopMm: area.marginTopMm.toNumber(),
    marginRightMm: area.marginRightMm.toNumber(),
    marginBottomMm: area.marginBottomMm.toNumber(),
    marginLeftMm: area.marginLeftMm.toNumber(),
  };
  const snapshot = {
    schemaVersion: 1,
    projectId: crypto.randomUUID(),
    projectVersion: 3,
    approvedAt: new Date().toISOString(),
    tenantId: tenant.id,
    productVariantId: variant.id,
    template: { id: template.id, slug: "coordinates-with-names", version: template.version },
    location: {
      latitude: 40.6694,
      longitude: -73.9624,
      coordinateFormat: "cardinal",
      formattedCoordinates: "40.669400° N, 73.962400° W",
      placeLabel: "Brooklyn Botanic Garden",
    },
    engravingArea,
    personalization: {
      templateId: template.id,
      primaryText: "M + A",
      secondaryText: "",
      dateText: "",
      message: "",
      fontFamily: "serif",
      alignment: "center",
      fontScale: 1,
      letterSpacingMm: 0.04,
    },
    document: {
      schemaVersion: 1,
      engravingArea,
      safeRect: {
        xMm: engravingArea.marginLeftMm,
        yMm: engravingArea.marginTopMm,
        widthMm: engravingArea.widthMm - engravingArea.marginLeftMm - engravingArea.marginRightMm,
        heightMm: engravingArea.heightMm - engravingArea.marginTopMm - engravingArea.marginBottomMm,
      },
      elements: [{
        id: "names",
        type: "text",
        role: "Names",
        content: "M + A",
        xMm: 16,
        yMm: 2,
        widthMm: 6,
        heightMm: 1.4,
        fontSizeMm: 1.25,
        fontFamily: "serif",
        alignment: "center",
        letterSpacingMm: 0.04,
      }],
      warnings: [],
      fitsSafeArea: true,
    },
  };

  await prisma.order.create({
    data: {
      id: orderId,
      tenantId: tenant.id,
      number: `S5-${runId.slice(0, 8)}`,
      status: "PAID",
      paymentStatus: "SUCCEEDED",
      fulfillmentMethod: "PICKUP",
      currency: "USD",
      subtotalCents: variant.priceCents,
      totalCents: variant.priceCents,
      customerEmail: `buyer-${runId}@example.invalid`,
      customerName: "Sprint 5 Buyer",
      placedAt: new Date(),
      items: {
        create: {
          id: orderItemId,
          productVariantId: variant.id,
          productName: variant.product.name,
          sku: variant.sku,
          quantity: 1,
          unitPriceCents: variant.priceCents,
          designSnapshot: snapshot,
        },
      },
    },
  });

  const itemForJob = {
    id: orderItemId,
    quantity: 1,
    productVariant: { product: { estimatedSetupSec: variant.product.estimatedSetupSec, estimatedEngravingSec: variant.product.estimatedEngravingSec } },
  };
  const createdCount = await prisma.$transaction((transaction) => production.createProductionJobsForPaidOrder(transaction, {
    tenantId: tenant.id,
    orderId,
    orderItems: [itemForJob],
    eventId: `evt-${runId}`,
  }));
  assert.equal(createdCount, 1);
  const duplicateCount = await prisma.$transaction((transaction) => production.createProductionJobsForPaidOrder(transaction, {
    tenantId: tenant.id,
    orderId,
    orderItems: [itemForJob],
    eventId: `evt-${runId}-duplicate`,
  }));
  assert.equal(duplicateCount, 0, "paid-event replay must not duplicate jobs");

  let job = (await production.listProductionJobs(tenant.id)).find((candidate) => candidate.order.id === orderId);
  assert.ok(job);
  assert.equal(job.status, "QUEUED");
  assert.equal(await production.getProductionJob(crypto.randomUUID(), job.id), null, "cross-tenant reads must fail closed");

  await assert.rejects(
    production.transitionProductionJob({ tenantId: tenant.id, jobId: job.id, actorUserId: operatorId, expectedVersion: job.version, status: "COMPLETED" }),
    (error: unknown) => error instanceof production.ProductionRepositoryError && error.code === "INVALID_PRODUCTION_JOB_TRANSITION",
  );
  job = await production.transitionProductionJob({
    tenantId: tenant.id,
    jobId: job.id,
    actorUserId: operatorId,
    expectedVersion: job.version,
    status: "READY",
  });
  await assert.rejects(
    production.transitionProductionJob({ tenantId: tenant.id, jobId: job.id, actorUserId: operatorId, expectedVersion: job.version - 1, status: "ENGRAVING" }),
    (error: unknown) => error instanceof production.ProductionRepositoryError && error.code === "PRODUCTION_VERSION_CONFLICT",
  );
  job = await production.transitionProductionJob({
    tenantId: tenant.id,
    jobId: job.id,
    actorUserId: operatorId,
    expectedVersion: job.version,
    status: "ENGRAVING",
  });
  assert.equal(job.assignedTo?.id, operatorId);
  job = await production.transitionProductionJob({
    tenantId: tenant.id,
    jobId: job.id,
    actorUserId: operatorId,
    expectedVersion: job.version,
    status: "QUALITY_CONTROL",
  });
  await assert.rejects(
    production.recordProductionQualityControl({
      tenantId: tenant.id,
      jobId: job.id,
      actorUserId: operatorId,
      expectedVersion: job.version,
      result: "PASS",
      checks: { spelling: true, placement: true, finish: false },
    }),
    (error: unknown) => error instanceof production.ProductionRepositoryError,
  );
  job = await production.recordProductionQualityControl({
    tenantId: tenant.id,
    jobId: job.id,
    actorUserId: operatorId,
    expectedVersion: job.version,
    result: "PASS",
    checks: { spelling: true, placement: true, finish: true },
  });
  job = await production.transitionProductionJob({
    tenantId: tenant.id,
    jobId: job.id,
    actorUserId: operatorId,
    expectedVersion: job.version,
    status: "COMPLETED",
  });
  assert.equal(job.status, "COMPLETED");
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status, "COMPLETED");

  const store = new MemoryProductionStore();
  const idempotencyKey = crypto.randomUUID();
  const file = await application.createProductionSvgExport({
    tenantId: tenant.id,
    jobId: job.id,
    actorUserId: operatorId,
    expectedVersion: job.version,
    idempotencyKey,
    store,
  });
  assert.equal(file.status, "READY");
  assert.equal(file.storageBucket, "production-exports");
  assert.equal(file.checksumSha256.length, 64);
  assert.equal(store.uploads, 1);
  const storedBytes = await store.download({ bucket: file.storageBucket, path: file.storagePath });
  const storedSvg = new TextDecoder().decode(storedBytes);
  assert.match(storedSvg, /^<\?xml/);
  assert.doesNotMatch(storedSvg, /<script|href=|<filter|\son[a-z]+=/i);

  const repeatedFile = await application.createProductionSvgExport({
    tenantId: tenant.id,
    jobId: job.id,
    actorUserId: operatorId,
    expectedVersion: job.version,
    idempotencyKey,
    store,
  });
  assert.equal(repeatedFile.id, file.id);
  assert.equal(store.uploads, 1, "idempotent export replay must not upload again");
  assert.equal((await production.getReadyProductionFile(tenant.id, file.id)).id, file.id);

  const audit = await production.listProductionAudit(tenant.id, [orderId, job.id, file.id]);
  assert.ok(audit.some((entry) => entry.action === "PRODUCTION_JOB_TRANSITIONED"));
  assert.ok(audit.some((entry) => entry.action === "PRODUCTION_QC_PASSED"));
  assert.ok(audit.some((entry) => entry.action === "PRODUCTION_EXPORT_STORED"));

  console.log(`Sprint 5 production flow passed. Job: ${job.id}; export: ${file.id}`);
} finally {
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorUserId: operatorId }, { entityId: { in: [orderId, orderItemId] } }] } });
  await prisma.productionFile.deleteMany({ where: { productionJob: { orderId } } });
  await prisma.productionJob.deleteMany({ where: { orderId } });
  await prisma.orderItem.deleteMany({ where: { orderId } });
  await prisma.order.deleteMany({ where: { id: orderId } });
  await prisma.tenantMembership.deleteMany({ where: { userId: operatorId } });
  await prisma.user.deleteMany({ where: { id: operatorId } });
  await prisma.$disconnect();
}

