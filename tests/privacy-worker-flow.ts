import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import {
  DurableJobType,
  PrismaClient,
  type DurableJob,
} from "@prisma/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the privacy worker flow.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const {
  processLeasedPrivacyJob,
} = await import("@/lib/application/privacy-worker");
const {
  completeDurableJob,
  leaseNextDurableJob,
} = await import("@/lib/db/durable-job-repository");
const {
  PrivacyArtifactStorageError,
} = await import("@/lib/integrations/storage/privacy-artifacts");

class MemoryArtifactStore {
  objects = new Map<string, Uint8Array>();
  configured() { return true; }
  async uploadImmutable(input: { path: string; bytes: Uint8Array }) {
    if (this.objects.has(input.path)) {
      throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_OBJECT_EXISTS");
    }
    this.objects.set(input.path, input.bytes);
  }
  async download(input: { path: string }) {
    const bytes = this.objects.get(input.path);
    if (!bytes) throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_OBJECT_NOT_FOUND");
    return bytes;
  }
  async remove(input: { paths: string[] }) {
    for (const path of input.paths) this.objects.delete(path);
  }
}

class MemoryProductionStore {
  objects = new Map<string, Uint8Array>();
  configured() { return true; }
  key(bucket: string, path: string) { return `${bucket}:${path}`; }
  async uploadImmutable(input: { bucket: string; path: string; bytes: Uint8Array }) {
    this.objects.set(this.key(input.bucket, input.path), input.bytes);
  }
  async download(input: { bucket: string; path: string }) {
    const bytes = this.objects.get(this.key(input.bucket, input.path));
    if (!bytes) throw new Error("PRODUCTION_STORAGE_OBJECT_NOT_FOUND");
    return bytes;
  }
  async remove(input: { bucket: string; paths: string[] }) {
    for (const path of input.paths) this.objects.delete(this.key(input.bucket, path));
  }
}

const artifactStore = new MemoryArtifactStore();
const productionStore = new MemoryProductionStore();
const removedMedia: string[] = [];
const dependencies = {
  artifactStore,
  productionStore,
  async removeMedia(paths: string[]) {
    removedMedia.push(...paths);
  },
};

const runId = crypto.randomUUID();
const old180 = new Date(Date.now() - 181 * 24 * 60 * 60 * 1_000);
const old90 = new Date(Date.now() - 91 * 24 * 60 * 60 * 1_000);
const old25Months = new Date();
old25Months.setUTCMonth(old25Months.getUTCMonth() - 25);
let tenantId: string | undefined;

async function runJob(job: DurableJob) {
  const workerId = crypto.randomUUID();
  await prisma.durableJob.update({
    where: { id: job.id },
    data: {
      status: "RUNNING",
      attemptCount: { increment: 1 },
      leaseOwner: workerId,
      leaseExpiresAt: new Date(Date.now() + 120_000),
    },
  });
  const leased = await prisma.durableJob.findUniqueOrThrow({ where: { id: job.id } });
  const result = await processLeasedPrivacyJob(leased, dependencies);
  await completeDurableJob({
    jobId: job.id,
    workerId,
    result,
  });
  return result;
}

try {
  const tenant = await prisma.tenant.create({
    data: {
      slug: `privacy-worker-${runId}`,
      name: "Privacy worker fixture",
      status: "ACTIVE",
      products: {
        create: {
          slug: `fixture-${runId}`,
          name: "Fixture pendant",
          sku: `FIX-${runId}`,
          status: "ACTIVE",
          basePriceCents: 5000,
          estimatedSetupSec: 60,
          estimatedEngravingSec: 120,
          variants: {
            create: {
              sku: `FIX-V-${runId}`,
              name: "Fixture variant",
              priceCents: 5000,
            },
          },
        },
      },
      storefrontConnections: {
        create: {
          provider: "SHOPIFY",
          shopDomain: `worker-${runId.slice(0, 12)}.myshopify.com`,
          externalShopId: `gid://shopify/Shop/${Date.now()}`,
          status: "DISCONNECTED",
          accessTokenCiphertext: "",
          scopes: [],
          apiVersion: "2026-07",
          syncPolicy: { schemaVersion: 1, mode: "test" },
        },
      },
    },
    include: {
      products: { include: { variants: true } },
      storefrontConnections: true,
    },
  });
  tenantId = tenant.id;
  const product = tenant.products[0]!;
  const variant = product.variants[0]!;
  const connection = tenant.storefrontConnections[0]!;

  const exportOrder = await prisma.order.create({
    data: {
      tenantId,
      storefrontConnectionId: connection.id,
      source: "SHOPIFY",
      externalOrderId: `gid://shopify/Order/${Date.now()}`,
      externalOrderLabel: "#EXPORT",
      number: `EXPORT-${runId}`,
      status: "COMPLETED",
      paymentStatus: "SUCCEEDED",
      fulfillmentMethod: "PROVIDER_MANAGED",
      currency: "USD",
      subtotalCents: 5000,
      totalCents: 5000,
      placedAt: old180,
      completedAt: old180,
      items: {
        create: {
          productVariantId: variant.id,
          productName: product.name,
          sku: variant.sku,
          quantity: 1,
          unitPriceCents: 5000,
          designSnapshot: {
            schemaVersion: 1,
            location: { latitude: "40.7128000", longitude: "-74.0060000" },
            personalization: { primaryText: "Private fixture" },
          },
          externalLineItemId: `line-${runId}`,
        },
      },
    },
  });

  const exportWebhook = await prisma.webhookEvent.create({
    data: {
      tenantId,
      provider: "shopify",
      externalId: `worker-export-${runId}`,
      eventType: "customers/data_request",
      payload: { privacyEvent: true },
      processedAt: new Date(),
    },
  });
  const exportRequest = await prisma.privacyRequest.create({
    data: {
      tenantId,
      storefrontConnectionId: connection.id,
      webhookEventId: exportWebhook.id,
      topic: "CUSTOMERS_DATA_REQUEST",
      status: "REVIEW_REQUIRED",
      disposition: "MERCHANT_EXPORT_REQUIRED",
      subjectReferenceHash: "a".repeat(64),
      resourceReferenceHashes: ["b".repeat(64)],
      requestedResourceCount: 1,
      matchedOrderCount: 1,
      dueAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1_000),
      evidence: { schemaVersion: 1 },
    },
  });
  const exportJob = await prisma.durableJob.create({
    data: {
      tenantId,
      privacyRequestId: exportRequest.id,
      storefrontConnectionId: connection.id,
      type: "PRIVACY_EXPORT",
      idempotencyKey: `worker-export:${runId}`,
      payload: { schemaVersion: 1, orderIds: [exportOrder.id] },
    },
  });
  const exportResult = await runJob(exportJob);
  assert.ok("artifactId" in exportResult);
  assert.equal(typeof exportResult.artifactId, "string");
  const exportArtifact = await prisma.privacyArtifact.findUniqueOrThrow({
    where: { privacyRequestId: exportRequest.id },
  });
  const exportBytes = await artifactStore.download({ path: exportArtifact.storagePath });
  const exportJson = JSON.parse(new TextDecoder().decode(exportBytes));
  assert.equal(exportJson.orders[0].items[0].designSnapshot.personalization.primaryText, "Private fixture");
  assert.equal((await prisma.privacyRequest.findUniqueOrThrow({
    where: { id: exportRequest.id },
  })).status, "REVIEW_REQUIRED");

  const mediaPath = `${tenantId}/${connection.id}/fixture/image.webp`;
  const publicUrl = `https://example.supabase.co/storage/v1/object/public/storefront-products/${mediaPath}`;
  const media = await prisma.storefrontMediaAsset.create({
    data: {
      tenantId,
      connectionId: connection.id,
      productId: product.id,
      productVariantId: variant.id,
      externalMediaId: `gid://shopify/MediaImage/${Date.now()}`,
      sourceUrl: "https://cdn.shopify.com/fixture.webp",
      storagePath: mediaPath,
      publicUrl,
      checksum: "c".repeat(64),
      contentType: "image/webp",
      status: "READY",
    },
  });
  await prisma.productMockup.create({
    data: {
      productId: product.id,
      productVariantId: variant.id,
      name: "Shopify fixture",
      imageUrl: publicUrl,
      transform: { schemaVersion: 1, mediaAssetId: media.id },
    },
  });
  await prisma.productRenderProfile.create({
    data: {
      tenantId,
      productId: product.id,
      productVariantId: variant.id,
      storefrontMediaAssetId: media.id,
      version: 1,
      status: "DRAFT",
    },
  });
  const purgeWebhook = await prisma.webhookEvent.create({
    data: {
      tenantId,
      provider: "shopify",
      externalId: `worker-purge-${runId}`,
      eventType: "shop/redact",
      payload: { privacyEvent: true },
      processedAt: new Date(),
    },
  });
  const purgeRequest = await prisma.privacyRequest.create({
    data: {
      tenantId,
      storefrontConnectionId: connection.id,
      webhookEventId: purgeWebhook.id,
      topic: "SHOP_REDACT",
      status: "REVIEW_REQUIRED",
      disposition: "SHOP_ERASURE_IN_PROGRESS",
      subjectReferenceHash: "d".repeat(64),
      resourceReferenceHashes: [],
      dueAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1_000),
      evidence: { schemaVersion: 1 },
    },
  });
  const purgeJob = await prisma.durableJob.create({
    data: {
      tenantId,
      privacyRequestId: purgeRequest.id,
      storefrontConnectionId: connection.id,
      type: "STOREFRONT_MEDIA_PURGE",
      idempotencyKey: `worker-purge:${runId}`,
      payload: { schemaVersion: 1, connectionId: connection.id },
    },
  });
  await runJob(purgeJob);
  assert.deepEqual(removedMedia, [mediaPath]);
  assert.equal(await prisma.storefrontMediaAsset.count({ where: { id: media.id } }), 0);
  assert.equal((await prisma.privacyRequest.findUniqueOrThrow({
    where: { id: purgeRequest.id },
  })).status, "COMPLETED");

  const productionOrder = await prisma.order.create({
    data: {
      tenantId,
      source: "DIRECT",
      number: `PROD-${runId}`,
      status: "COMPLETED",
      paymentStatus: "SUCCEEDED",
      fulfillmentMethod: "SHIPPING",
      currency: "USD",
      subtotalCents: 5000,
      totalCents: 5000,
      customerEmail: "fixture@example.test",
      customerName: "Sensitive fixture",
      shippingAddress: { line1: "private" },
      placedAt: old180,
      completedAt: old180,
      items: {
        create: {
          productVariantId: variant.id,
          productName: product.name,
          sku: variant.sku,
          quantity: 1,
          unitPriceCents: 5000,
          designSnapshot: {
            schemaVersion: 1,
            location: { latitude: "1.0000000", longitude: "2.0000000" },
          },
        },
      },
    },
    include: { items: true },
  });
  const productionJob = await prisma.productionJob.create({
    data: {
      tenantId,
      orderId: productionOrder.id,
      orderItemId: productionOrder.items[0]!.id,
      status: "COMPLETED",
      estimatedDurationSec: 120,
      actualDurationSec: 100,
      completedAt: old180,
    },
  });
  const productionPath = `${tenantId}/${productionJob.id}/${crypto.randomUUID()}.svg`;
  productionStore.objects.set(
    productionStore.key("production-exports", productionPath),
    new TextEncoder().encode("<svg/>"),
  );
  await prisma.productionFile.create({
    data: {
      tenantId,
      productionJobId: productionJob.id,
      idempotencyKey: crypto.randomUUID(),
      format: "SVG",
      status: "READY",
      version: 1,
      storagePath: productionPath,
      checksumSha256: "e".repeat(64),
      byteSize: 6,
      storedAt: old180,
    },
  });
  const productionRetention = await prisma.durableJob.create({
    data: {
      tenantId,
      type: DurableJobType.RETENTION_PRODUCTION_RECORDS,
      idempotencyKey: `worker-retention-production:${runId}`,
      payload: { schemaVersion: 1, scheduledFor: new Date().toISOString().slice(0, 10) },
    },
  });
  await runJob(productionRetention);
  assert.equal(await prisma.orderItem.count({ where: { orderId: productionOrder.id } }), 0);
  assert.equal(await prisma.retainedOrderItemSummary.count({ where: { orderId: productionOrder.id } }), 1);
  assert.equal(productionStore.objects.has(productionStore.key("production-exports", productionPath)), false);
  const retainedOrder = await prisma.order.findUniqueOrThrow({ where: { id: productionOrder.id } });
  assert.equal(retainedOrder.customerEmail, null);
  assert.equal(retainedOrder.shippingAddress, null);

  const guest = await prisma.guestSession.create({
    data: {
      tenantId,
      tokenHash: "f".repeat(64),
      createdAt: new Date(old90.getTime() - 24 * 60 * 60 * 1_000),
      lastSeenAt: old90,
      expiresAt: new Date(old90.getTime() + 12 * 60 * 60 * 1_000),
    },
  });
  const guestProject = await prisma.designProject.create({
    data: {
      tenantId,
      guestSessionId: guest.id,
      productVariantId: variant.id,
      name: "Expired private draft",
      latitude: 10,
      longitude: 20,
      formattedCoordinates: "10, 20",
      canvasState: { schemaVersion: 1 },
      lastEditedAt: old90,
    },
  });
  const guestRetention = await prisma.durableJob.create({
    data: {
      tenantId,
      type: DurableJobType.RETENTION_GUEST_DRAFTS,
      idempotencyKey: `worker-retention-guest:${runId}`,
      payload: { schemaVersion: 1, scheduledFor: new Date().toISOString().slice(0, 10) },
    },
  });
  await runJob(guestRetention);
  assert.equal(await prisma.designProject.count({ where: { id: guestProject.id } }), 0);
  assert.equal(await prisma.guestSession.count({ where: { id: guest.id } }), 0);

  const evidenceWebhook = await prisma.webhookEvent.create({
    data: {
      tenantId,
      provider: "shopify",
      externalId: `worker-evidence-${runId}`,
      eventType: "customers/data_request",
      payload: { privacyEvent: true },
      processedAt: old25Months,
      createdAt: old25Months,
    },
  });
  const evidenceRequest = await prisma.privacyRequest.create({
    data: {
      tenantId,
      storefrontConnectionId: connection.id,
      webhookEventId: evidenceWebhook.id,
      topic: "CUSTOMERS_DATA_REQUEST",
      status: "COMPLETED",
      disposition: "NO_MATCHING_DATA",
      subjectReferenceHash: "1".repeat(64),
      resourceReferenceHashes: [],
      dueAt: old25Months,
      completedAt: old25Months,
      evidence: { schemaVersion: 1 },
      createdAt: old25Months,
    },
  });
  const evidenceRetention = await prisma.durableJob.create({
    data: {
      tenantId,
      type: DurableJobType.RETENTION_PRIVACY_EVIDENCE,
      idempotencyKey: `worker-retention-evidence:${runId}`,
      payload: { schemaVersion: 1, scheduledFor: new Date().toISOString().slice(0, 10) },
    },
  });
  await runJob(evidenceRetention);
  assert.equal(await prisma.privacyRequest.count({ where: { id: evidenceRequest.id } }), 0);
  assert.equal(await prisma.webhookEvent.count({ where: { id: evidenceWebhook.id } }), 0);
  assert.equal(await prisma.privacyRetentionMetric.count({ where: { tenantId } }), 1);

  const leaseProbe = await prisma.durableJob.create({
    data: {
      tenantId,
      type: DurableJobType.RETENTION_GUEST_DRAFTS,
      idempotencyKey: `worker-lease:${runId}`,
      payload: { schemaVersion: 1, scheduledFor: new Date().toISOString().slice(0, 10) },
      availableAt: new Date(0),
    },
  });
  const [firstLease, secondLease] = await Promise.all([
    leaseNextDurableJob({ workerId: crypto.randomUUID(), tenantId }),
    leaseNextDurableJob({ workerId: crypto.randomUUID(), tenantId }),
  ]);
  const leasedIds = [firstLease?.id, secondLease?.id].filter(Boolean);
  assert.equal(leasedIds.filter((id) => id === leaseProbe.id).length, 1);

  console.log(JSON.stringify({
    durableExportGeneratedAndVerified: true,
    mediaStorageAndMetadataPurged: true,
    completedProductionSnapshotSeparatedAfter180Days: true,
    expiredGuestDraftPurgedAfter90Days: true,
    oldPrivacyEvidenceAggregatedAndPurged: true,
    concurrentLeaseClaimedOnce: true,
  }));
} finally {
  if (tenantId) {
    await prisma.auditLog.deleteMany({ where: { tenantId } });
    await prisma.durableJob.deleteMany({ where: { tenantId } });
    await prisma.privacyArtifact.deleteMany({ where: { tenantId } });
    await prisma.privacyRequest.deleteMany({ where: { tenantId } });
    await prisma.webhookEvent.deleteMany({ where: { tenantId } });
    await prisma.productionFile.deleteMany({ where: { tenantId } });
    await prisma.productionJob.deleteMany({ where: { tenantId } });
    await prisma.storefrontOrderIssue.deleteMany({ where: { tenantId } });
    await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
    await prisma.retainedOrderItemSummary.deleteMany({ where: { tenantId } });
    await prisma.order.deleteMany({ where: { tenantId } });
    await prisma.privacyRetentionMetric.deleteMany({ where: { tenantId } });
    await prisma.storefrontDesignSession.deleteMany({ where: { tenantId } });
    await prisma.designProject.deleteMany({ where: { tenantId } });
    await prisma.guestSession.deleteMany({ where: { tenantId } });
    await prisma.productRenderProfile.deleteMany({ where: { tenantId } });
    await prisma.storefrontMediaAsset.deleteMany({ where: { tenantId } });
    await prisma.storefrontSyncRun.deleteMany({ where: { tenantId } });
    await prisma.storefrontVariantLink.deleteMany({ where: { tenantId } });
    await prisma.storefrontProductLink.deleteMany({ where: { tenantId } });
    await prisma.storefrontConnection.deleteMany({ where: { tenantId } });
    await prisma.product.deleteMany({ where: { tenantId } });
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
  }
  await prisma.$disconnect();
}
