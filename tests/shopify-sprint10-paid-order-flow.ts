import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import { prismaPgConfig } from "@/lib/db/connection";

config({ path: ".env.local", quiet: true });
config({ quiet: true });
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("A database connection is required for the Shopify Sprint 10 flow.");

const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });
const runId = crypto.randomUUID();
const createdOrderIds: string[] = [];
const createdBillingEntityIds: string[] = [];

const {
  processShopifyOrderCancellation,
  processShopifyPaidOrder,
  processShopifyRefund,
} = await import("@/lib/db/shopify-order-repository");
const {
  completeShopifyUsageEvent,
  leaseNextShopifyUsageEvent,
} = await import("@/lib/db/shopify-billing-repository");
const { deliverLeasedShopifyUsageEvent } = await import("@/lib/application/shopify-billing-worker");
const { markProductionFileStored } = await import("@/lib/db/production-repository");
const { approvedDesignSnapshotSchema } = await import("@/lib/domain/production/snapshot");
const { generateProductionSvg } = await import("@/lib/domain/production/svg");

function paidOrder(input: {
  suffix: string;
  externalProductId: string;
  externalVariantId: string;
  designReference: string;
}) {
  return {
    externalOrderId: `gid://shopify/Order/${Date.now()}${input.suffix}`,
    externalOrderLabel: `#S10-${runId.slice(0, 8)}-${input.suffix}`,
    currency: "USD",
    subtotalCents: 4900,
    totalCents: 4900,
    financialStatus: "paid",
    processedAt: new Date(),
    lines: [
      {
        externalLineItemId: `gid://shopify/LineItem/${Date.now()}${input.suffix}1`,
        externalProductId: input.externalProductId,
        externalVariantId: input.externalVariantId,
        quantity: 2,
        unitPriceCents: 2450,
        hasDesignProperty: true,
        designReference: input.designReference,
        designReferenceValid: true,
      },
      {
        externalLineItemId: `gid://shopify/LineItem/${Date.now()}${input.suffix}2`,
        externalProductId: input.externalProductId,
        externalVariantId: input.externalVariantId,
        quantity: 1,
        unitPriceCents: 1000,
        hasDesignProperty: true,
        designReference: `csd_${"u".repeat(39)}${input.suffix}`,
        designReferenceValid: true,
      },
      {
        externalLineItemId: `gid://shopify/LineItem/${Date.now()}${input.suffix}3`,
        externalProductId: input.externalProductId,
        externalVariantId: input.externalVariantId,
        quantity: 1,
        unitPriceCents: 1000,
        hasDesignProperty: false,
        designReference: null,
        designReferenceValid: false,
      },
    ],
  };
}

try {
  const session = await prisma.storefrontDesignSession.findFirst({
    where: {
      status: "APPROVED",
      designReference: { not: null },
      designProject: { status: "APPROVED", approvedSnapshot: { not: undefined } },
      connection: { status: "ACTIVE", disconnectedAt: null },
    },
    include: { connection: true, designProject: true },
    orderBy: { approvedAt: "desc" },
  });
  if (!session) {
    throw new Error(
      "SHOPIFY_SPRINT10_REQUIRES_AN_APPROVED_STOREFRONT_DESIGN_SESSION; complete the staging buyer design and approval path first",
    );
  }
  assert.ok(session.designReference);
  assert.ok(session.designProject?.approvedSnapshot);

  const orderInput = paidOrder({
    suffix: "41",
    externalProductId: session.externalProductId,
    externalVariantId: session.externalVariantId,
    designReference: session.designReference,
  });
  const first = await processShopifyPaidOrder({
    connection: {
      id: session.connection.id,
      tenantId: session.connection.tenantId,
      shopDomain: session.connection.shopDomain,
    },
    webhookEventId: `s10-${runId}-first`,
    order: orderInput,
  });
  createdOrderIds.push(first.orderId);
  assert.equal(first.createdJobCount, 1, "one personalized paid line should create one job");
  assert.equal(first.openIssueCount, 1, "unknown opaque reference should enter review");

  const replay = await processShopifyPaidOrder({
    connection: {
      id: session.connection.id,
      tenantId: session.connection.tenantId,
      shopDomain: session.connection.shopDomain,
    },
    webhookEventId: `s10-${runId}-reordered`,
    order: orderInput,
  });
  assert.equal(replay.createdJobCount, 0, "a reordered event must not duplicate the production job");
  assert.equal(replay.openIssueCount, 1, "a reordered event must not duplicate the review issue");

  const stored = await prisma.order.findUniqueOrThrow({
    where: { id: first.orderId },
    include: { items: true, productionJobs: true, storefrontIssues: true },
  });
  assert.equal(stored.source, "SHOPIFY");
  assert.equal(stored.customerEmail, null);
  assert.equal(stored.customerName, null);
  assert.equal(stored.shippingAddress, null);
  assert.equal(stored.items.length, 1);
  assert.equal(stored.productionJobs.length, 1);
  assert.equal(stored.storefrontIssues.length, 1);
  assert.equal(stored.items[0].quantity, 2, "quantity is frozen on the immutable line");

  const snapshot = approvedDesignSnapshotSchema.parse(stored.items[0].designSnapshot);
  assert.equal(snapshot.schemaVersion, 2);
  assert.equal(snapshot.storefrontBinding?.shopDomain, session.connection.shopDomain);
  const svg = generateProductionSvg(snapshot, orderInput.externalOrderLabel);
  assert.match(svg, /<svg /);
  assert.doesNotMatch(svg, /<script|onload=|(?:xlink:)?href=/i);

  const job = stored.productionJobs[0];
  const actor = await prisma.tenantMembership.findFirstOrThrow({
    where: { tenantId: session.connection.tenantId, status: "ACTIVE" },
    select: { userId: true },
  });
  const latestFile = await prisma.productionFile.aggregate({
    where: { productionJobId: job.id, format: "SVG" },
    _max: { version: true },
  });
  const fileId = crypto.randomUUID();
  await prisma.productionFile.create({
    data: {
      id: fileId,
      tenantId: session.connection.tenantId,
      productionJobId: job.id,
      idempotencyKey: crypto.randomUUID(),
      format: "SVG",
      status: "PENDING",
      version: (latestFile._max.version ?? 0) + 1,
      storageBucket: "production-exports",
      storagePath: `${session.connection.tenantId}/${job.id}/${fileId}.svg`,
      checksumSha256: "a".repeat(64),
      byteSize: 100,
    },
  });
  createdBillingEntityIds.push(fileId);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await markProductionFileStored({
      tenantId: session.connection.tenantId,
      fileId,
      actorUserId: actor.userId,
      usageMeterHandle: "production_ready_export",
    });
  }
  const usageEvents = await prisma.shopifyUsageEvent.findMany({ where: { productionFileId: fileId } });
  assert.equal(usageEvents.length, 1, "one ready Shopify export must create at most one usage event");
  assert.equal(usageEvents[0].status, "PENDING");
  createdBillingEntityIds.push(usageEvents[0].id);
  const leasedUsage = await leaseNextShopifyUsageEvent({ eventId: usageEvents[0].id });
  assert.ok(leasedUsage, "the committed usage event must be leaseable");
  const appEventsProvider = {
    configured: () => true,
    deliverBillingEvent: async (event: { shopId: string; eventHandle: string; quantity: string }) => {
      assert.equal(event.shopId, session.connection.externalShopId);
      assert.equal(event.eventHandle, "production_ready_export");
      assert.equal(event.quantity, "1");
      return { acceptedReference: `app-events:test:${usageEvents[0].id}`, idempotentReplay: false };
    },
  };
  const acceptedUsage = await deliverLeasedShopifyUsageEvent(leasedUsage, appEventsProvider);
  await completeShopifyUsageEvent({ event: leasedUsage, acceptedReference: acceptedUsage.acceptedReference });
  const deliveredUsage = await prisma.shopifyUsageEvent.findUniqueOrThrow({ where: { id: usageEvents[0].id } });
  assert.equal(deliveredUsage.status, "DELIVERED");
  assert.equal(deliveredUsage.attemptCount, 1);

  const partialRefund = await processShopifyRefund({
    connection: {
      id: session.connection.id,
      tenantId: session.connection.tenantId,
      shopDomain: session.connection.shopDomain,
    },
    webhookEventId: `s12-${runId}-partial-refund`,
    refund: {
      externalRefundId: `gid://shopify/Refund/${Date.now()}51`,
      externalOrderId: orderInput.externalOrderId,
      createdAt: new Date(),
      lines: [{ externalLineItemId: orderInput.lines[0].externalLineItemId, quantity: 1 }],
    },
  });
  assert.equal(partialRefund.disposition, "needs_review");
  assert.equal(partialRefund.paymentStatus, "PARTIALLY_REFUNDED");
  assert.equal((await prisma.productionJob.findUniqueOrThrow({ where: { id: job.id } })).status, "QUEUED");

  const fullRefund = await processShopifyRefund({
    connection: {
      id: session.connection.id,
      tenantId: session.connection.tenantId,
      shopDomain: session.connection.shopDomain,
    },
    webhookEventId: `s12-${runId}-full-refund`,
    refund: {
      externalRefundId: `gid://shopify/Refund/${Date.now()}52`,
      externalOrderId: orderInput.externalOrderId,
      createdAt: new Date(),
      lines: [{ externalLineItemId: orderInput.lines[0].externalLineItemId, quantity: 1 }],
    },
  });
  assert.equal(fullRefund.disposition, "refunded");
  assert.equal(fullRefund.paymentStatus, "REFUNDED");
  assert.equal((await prisma.productionJob.findUniqueOrThrow({ where: { id: job.id } })).status, "CANCELLED");
  const refundedOrder = await prisma.order.findUniqueOrThrow({ where: { id: first.orderId } });
  assert.equal(refundedOrder.status, "CANCELLED");

  const cancellationAfterRefund = await processShopifyOrderCancellation({
    connection: {
      id: session.connection.id,
      tenantId: session.connection.tenantId,
      shopDomain: session.connection.shopDomain,
    },
    webhookEventId: `s12-${runId}-cancelled`,
    cancellation: {
      externalOrderId: orderInput.externalOrderId,
      externalOrderLabel: orderInput.externalOrderLabel,
      financialStatus: "refunded",
      cancelledAt: new Date(),
    },
  });
  assert.equal(cancellationAfterRefund.disposition, "cancelled");

  const replayAfterCancellation = await processShopifyPaidOrder({
    connection: {
      id: session.connection.id,
      tenantId: session.connection.tenantId,
      shopDomain: session.connection.shopDomain,
    },
    webhookEventId: `s12-${runId}-late-paid-replay`,
    order: orderInput,
  });
  assert.equal(replayAfterCancellation.createdJobCount, 0);
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: first.orderId } })).status, "CANCELLED");

  const otherConnection = await prisma.storefrontConnection.findFirst({
    where: { id: { not: session.connection.id }, status: "ACTIVE", disconnectedAt: null },
  });
  assert.ok(otherConnection, "a second active Shopify connection is required for cross-store acceptance");
  const crossShopInput = paidOrder({
    suffix: "42",
    externalProductId: session.externalProductId,
    externalVariantId: session.externalVariantId,
    designReference: session.designReference,
  });
  const crossShop = await processShopifyPaidOrder({
    connection: {
      id: otherConnection.id,
      tenantId: otherConnection.tenantId,
      shopDomain: otherConnection.shopDomain,
    },
    webhookEventId: `s10-${runId}-wrong-shop`,
    order: crossShopInput,
  });
  createdOrderIds.push(crossShop.orderId);
  assert.equal(crossShop.createdJobCount, 0, "a design from another store must create no output");
  const wrongShopIssues = await prisma.storefrontOrderIssue.findMany({ where: { orderId: crossShop.orderId } });
  assert.equal(wrongShopIssues.some((issue) => issue.code === "WRONG_SHOP"), true);

  const [security] = await prisma.$queryRaw<Array<{
    rlsEnabled: boolean;
    anonHasDataPrivilege: boolean;
    authenticatedHasDataPrivilege: boolean;
  }>>`
    SELECT
      c.relrowsecurity AS "rlsEnabled",
      has_table_privilege('anon', 'public."StorefrontOrderIssue"', 'SELECT,INSERT,UPDATE,DELETE') AS "anonHasDataPrivilege",
      has_table_privilege('authenticated', 'public."StorefrontOrderIssue"', 'SELECT,INSERT,UPDATE,DELETE') AS "authenticatedHasDataPrivilege"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'StorefrontOrderIssue'
  `;
  assert.equal(security.rlsEnabled, true);
  assert.equal(security.anonHasDataPrivilege, false);
  assert.equal(security.authenticatedHasDataPrivilege, false);

  console.log(JSON.stringify({
    paidLineCreatesOneJob: true,
    replayCreatesNoDuplicate: true,
    unknownReferenceEntersReview: true,
    wrongShopCreatesNoOutput: true,
    snapshotV2ExportsSafeSvg: true,
    readyExportCreatesOneUsageEvent: true,
    usageEventDeliveryIsLeasedAndIdempotent: true,
    partialAndFullRefundsStopSafeProduction: true,
    cancelledOrderHistorySurvivesPaidReplay: true,
    buyerIdentityNotCopied: true,
    serverOnlyIssueTable: true,
  }));
} finally {
  for (const orderId of createdOrderIds) {
    const files = await prisma.productionFile.findMany({
      where: { productionJob: { orderId } },
      select: { id: true },
    });
    await prisma.shopifyUsageEvent.deleteMany({ where: { productionFileId: { in: files.map((file) => file.id) } } });
    await prisma.productionFile.deleteMany({ where: { productionJob: { orderId } } });
    await prisma.productionJob.deleteMany({ where: { orderId } });
    await prisma.storefrontOrderIssue.deleteMany({ where: { orderId } });
    await prisma.orderItem.deleteMany({ where: { orderId } });
    await prisma.order.deleteMany({ where: { id: orderId } });
    await prisma.auditLog.deleteMany({ where: { entityId: orderId } });
  }
  if (createdBillingEntityIds.length) {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: createdBillingEntityIds } } });
  }
  await prisma.$disconnect();
}
