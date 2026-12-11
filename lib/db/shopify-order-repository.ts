import "server-only";

import {
  OrderSource,
  OrderStatus,
  PaymentStatus,
  ProductionJobStatus,
  Prisma,
  StorefrontDesignSessionStatus,
  StorefrontOrderIssueCode,
} from "@prisma/client";
import { z } from "zod";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { createProductionJobsForPaidOrder } from "@/lib/db/production-repository";
import { approvedDesignSnapshotSchema } from "@/lib/domain/production/snapshot";
import type {
  NormalizedShopifyPaidLine,
  NormalizedShopifyPaidOrder,
  NormalizedShopifyOrderCancellation,
  NormalizedShopifyRefund,
} from "@/lib/domain/storefront/shopify-order";
import { personalizationFeeShortfalls } from "@/lib/domain/storefront/personalization-fee";

export class ShopifyOrderRepositoryError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_ORDER_NOT_PAID"
    | "SHOPIFY_ORDER_TENANT_MISMATCH") {
    super(code);
  }
}

const recoverablePaidWebhookPayloadSchema = z.object({
  schemaVersion: z.literal(2),
  shopDomain: z.string().regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/),
  externalOrderId: z.string().regex(/^gid:\/\/shopify\/Order\/\d+$/),
});

type ShopifyOrderConnection = {
  id: string;
  tenantId: string;
  shopDomain: string;
};

function internalOrderNumber(connectionId: string, externalOrderId: string) {
  return `SHP-${connectionId.slice(0, 8)}-${externalOrderId.split("/").at(-1)}`;
}

function providerLineSnapshot(
  shopDomain: string,
  order: NormalizedShopifyPaidOrder,
  line: NormalizedShopifyPaidLine,
) {
  return {
    schemaVersion: 1,
    provider: "SHOPIFY",
    shopDomain,
    externalOrderId: order.externalOrderId,
    externalOrderLabel: order.externalOrderLabel,
    externalLineItemId: line.externalLineItemId,
    externalProductId: line.externalProductId,
    externalVariantId: line.externalVariantId,
    designReference: line.designReference,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    currency: order.currency,
    financialStatus: order.financialStatus,
  } satisfies Prisma.InputJsonObject;
}

async function createIssue(
  transaction: Prisma.TransactionClient,
  input: {
    tenantId: string;
    orderId: string;
    shopDomain: string;
    order: NormalizedShopifyPaidOrder;
    line: NormalizedShopifyPaidLine;
    code: StorefrontOrderIssueCode;
  },
) {
  await transaction.storefrontOrderIssue.create({
    data: {
      tenantId: input.tenantId,
      orderId: input.orderId,
      externalLineItemId: input.line.externalLineItemId,
      externalProductId: input.line.externalProductId,
      externalVariantId: input.line.externalVariantId,
      designReference: input.line.designReference,
      code: input.code,
      providerSnapshot: providerLineSnapshot(input.shopDomain, input.order, input.line),
    },
  });
}

export async function processShopifyPaidOrder(input: {
  connection: ShopifyOrderConnection;
  webhookEventId: string;
  order: NormalizedShopifyPaidOrder;
}) {
  if (input.order.financialStatus !== "paid") {
    throw new ShopifyOrderRepositoryError("SHOPIFY_ORDER_NOT_PAID");
  }
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    let order = await transaction.order.findUnique({
      where: {
        storefrontConnectionId_externalOrderId: {
          storefrontConnectionId: input.connection.id,
          externalOrderId: input.order.externalOrderId,
        },
      },
    });
    if (order && (
      order.tenantId !== input.connection.tenantId
      || order.source !== OrderSource.SHOPIFY
      || order.storefrontConnectionId !== input.connection.id
    )) {
      throw new ShopifyOrderRepositoryError("SHOPIFY_ORDER_TENANT_MISMATCH");
    }
    order ??= await transaction.order.create({
      data: {
        tenantId: input.connection.tenantId,
        storefrontConnectionId: input.connection.id,
        source: OrderSource.SHOPIFY,
        externalOrderId: input.order.externalOrderId,
        externalOrderLabel: input.order.externalOrderLabel,
        providerSnapshot: {
          schemaVersion: 1,
          provider: "SHOPIFY",
          shopDomain: input.connection.shopDomain,
          externalOrderId: input.order.externalOrderId,
          externalOrderLabel: input.order.externalOrderLabel,
          financialStatus: input.order.financialStatus,
          currency: input.order.currency,
          subtotalCents: input.order.subtotalCents,
          totalCents: input.order.totalCents,
          processedAt: input.order.processedAt?.toISOString() ?? null,
        },
        number: internalOrderNumber(input.connection.id, input.order.externalOrderId),
        status: OrderStatus.PAID,
        paymentStatus: PaymentStatus.SUCCEEDED,
        fulfillmentMethod: "PROVIDER_MANAGED",
        currency: input.order.currency,
        subtotalCents: input.order.subtotalCents,
        totalCents: input.order.totalCents,
        customerEmail: null,
        placedAt: input.order.processedAt ?? new Date(),
      },
    });

    const createdItems: Array<{
      id: string;
      quantity: number;
      productVariant: { product: { estimatedSetupSec: number; estimatedEngravingSec: number } };
    }> = [];
    let issueCount = 0;
    let ignoredCount = 0;
    const feeChecks: Array<{ line: NormalizedShopifyPaidLine; feeVariantId: string }> = [];

    for (const line of input.order.lines) {
      if (!line.hasDesignProperty) {
        ignoredCount += 1;
        continue;
      }
      const [existingItem, existingIssue] = await Promise.all([
        transaction.orderItem.findUnique({
          where: {
            orderId_externalLineItemId: {
              orderId: order.id,
              externalLineItemId: line.externalLineItemId,
            },
          },
          select: { id: true },
        }),
        transaction.storefrontOrderIssue.findUnique({
          where: {
            orderId_externalLineItemId: {
              orderId: order.id,
              externalLineItemId: line.externalLineItemId,
            },
          },
          select: { id: true },
        }),
      ]);
      if (existingItem || existingIssue) continue;

      if (!line.designReferenceValid || !line.designReference) {
        await createIssue(transaction, {
          tenantId: input.connection.tenantId,
          orderId: order.id,
          shopDomain: input.connection.shopDomain,
          order: input.order,
          line,
          code: StorefrontOrderIssueCode.INVALID_DESIGN_REFERENCE,
        });
        issueCount += 1;
        continue;
      }

      const session = await transaction.storefrontDesignSession.findUnique({
        where: { designReference: line.designReference },
        include: {
          designProject: true,
          productVariant: { include: { product: true } },
        },
      });
      if (!session) {
        await createIssue(transaction, {
          tenantId: input.connection.tenantId,
          orderId: order.id,
          shopDomain: input.connection.shopDomain,
          order: input.order,
          line,
          code: StorefrontOrderIssueCode.UNKNOWN_DESIGN_REFERENCE,
        });
        issueCount += 1;
        continue;
      }
      if (session.tenantId !== input.connection.tenantId || session.connectionId !== input.connection.id) {
        await createIssue(transaction, {
          tenantId: input.connection.tenantId,
          orderId: order.id,
          shopDomain: input.connection.shopDomain,
          order: input.order,
          line,
          code: StorefrontOrderIssueCode.WRONG_SHOP,
        });
        issueCount += 1;
        continue;
      }
      if (
        session.status !== StorefrontDesignSessionStatus.APPROVED
        || session.externalProductId !== line.externalProductId
        || session.externalVariantId !== line.externalVariantId
        || !session.designProject
        || session.designProject.status !== "APPROVED"
      ) {
        await createIssue(transaction, {
          tenantId: input.connection.tenantId,
          orderId: order.id,
          shopDomain: input.connection.shopDomain,
          order: input.order,
          line,
          code: StorefrontOrderIssueCode.DESIGN_BINDING_MISMATCH,
        });
        issueCount += 1;
        continue;
      }

      const snapshot = approvedDesignSnapshotSchema.safeParse(session.designProject.approvedSnapshot);
      const binding = snapshot.success ? snapshot.data.storefrontBinding : null;
      if (
        !snapshot.success
        || snapshot.data.tenantId !== input.connection.tenantId
        || snapshot.data.projectId !== session.designProject.id
        || snapshot.data.productVariantId !== session.productVariantId
        || !binding
        || binding.shopDomain !== input.connection.shopDomain
        || binding.connectionId !== input.connection.id
        || binding.externalProductId !== line.externalProductId
        || binding.externalVariantId !== line.externalVariantId
      ) {
        await createIssue(transaction, {
          tenantId: input.connection.tenantId,
          orderId: order.id,
          shopDomain: input.connection.shopDomain,
          order: input.order,
          line,
          code: StorefrontOrderIssueCode.SNAPSHOT_INVALID,
        });
        issueCount += 1;
        continue;
      }

      const item = await transaction.orderItem.create({
        data: {
          orderId: order.id,
          productVariantId: session.productVariantId,
          designProjectId: session.designProject.id,
          productName: session.productVariant.product.name,
          sku: session.productVariant.sku,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          designSnapshot: snapshot.data as unknown as Prisma.InputJsonValue,
          externalLineItemId: line.externalLineItemId,
          designReference: line.designReference,
          providerSnapshot: providerLineSnapshot(input.connection.shopDomain, input.order, line),
        },
      });
      const feeVariantId = binding.personalizationFee?.externalVariantId;
      if (feeVariantId) feeChecks.push({ line, feeVariantId });
      createdItems.push({
        id: item.id,
        quantity: item.quantity,
        productVariant: {
          product: {
            estimatedSetupSec: session.productVariant.product.estimatedSetupSec,
            estimatedEngravingSec: session.productVariant.product.estimatedEngravingSec,
          },
        },
      });
    }

    // Backstop for the checkout rule: production continues, but the merchant
    // sees every paid design whose approved personalization fee was not paid.
    const shortfalls = personalizationFeeShortfalls({
      designLines: feeChecks.map(({ line, feeVariantId }) => ({
        externalLineItemId: line.externalLineItemId,
        quantity: line.quantity,
        feeVariantId,
      })),
      orderLines: input.order.lines,
    });
    for (const { line } of feeChecks) {
      if (!shortfalls.has(line.externalLineItemId)) continue;
      await createIssue(transaction, {
        tenantId: input.connection.tenantId,
        orderId: order.id,
        shopDomain: input.connection.shopDomain,
        order: input.order,
        line,
        code: StorefrontOrderIssueCode.PERSONALIZATION_FEE_MISSING,
      });
      issueCount += 1;
    }

    const createdJobCount = await createProductionJobsForPaidOrder(transaction, {
      tenantId: input.connection.tenantId,
      orderId: order.id,
      orderItems: createdItems,
      eventId: input.webhookEventId,
    });
    const [jobCount, openIssueCount] = await Promise.all([
      transaction.productionJob.count({ where: { tenantId: input.connection.tenantId, orderId: order.id } }),
      transaction.storefrontOrderIssue.count({
        where: { tenantId: input.connection.tenantId, orderId: order.id, status: "OPEN" },
      }),
    ]);
    if (jobCount === 0 && openIssueCount > 0) {
      await transaction.order.updateMany({
        where: {
          id: order.id,
          tenantId: input.connection.tenantId,
          source: OrderSource.SHOPIFY,
          status: { in: [OrderStatus.PAID, OrderStatus.READY_FOR_PRODUCTION] },
        },
        data: { status: OrderStatus.AWAITING_APPROVAL },
      });
    }
    await transaction.auditLog.create({
      data: {
        tenantId: input.connection.tenantId,
        action: "SHOPIFY_PAID_ORDER_REDUCED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          webhookEventId: input.webhookEventId,
          externalOrderId: input.order.externalOrderId,
          createdJobCount,
          issueCount,
          ignoredCount,
        },
      },
    });
    return {
      disposition: createdJobCount > 0 ? "production_created" : openIssueCount > 0 ? "needs_review" : "recorded",
      orderId: order.id,
      createdJobCount,
      openIssueCount,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
}

export function getLatestRecoverableShopifyPaidWebhook(tenantId: string, shopDomain: string) {
  return withPrismaRead(async (prisma) => {
    const events = await prisma.webhookEvent.findMany({
      where: {
        tenantId,
        provider: "shopify",
        eventType: "orders/paid",
        processedAt: null,
        failedAt: { not: null },
      },
      select: { id: true, payload: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    for (const event of events) {
      const payload = recoverablePaidWebhookPayloadSchema.safeParse(event.payload);
      if (payload.success && payload.data.shopDomain === shopDomain) {
        return {
          id: event.id,
          externalOrderId: payload.data.externalOrderId,
          createdAt: event.createdAt,
        };
      }
    }
    return null;
  });
}

export function listOpenStorefrontOrderIssues(tenantId: string, limit = 100) {
  return withPrismaRead(async (prisma) => {
    const issues = await prisma.storefrontOrderIssue.findMany({
      where: { tenantId, status: "OPEN" },
      include: {
        order: {
          select: {
            id: true,
            number: true,
            externalOrderLabel: true,
            placedAt: true,
            storefrontConnection: { select: { shopDomain: true, displayName: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
      take: Math.min(limit, 100),
    });
    return issues.map((issue) => ({
      id: issue.id,
      code: issue.code,
      designReference: issue.designReference,
      externalLineItemId: issue.externalLineItemId,
      externalProductId: issue.externalProductId,
      externalVariantId: issue.externalVariantId,
      createdAt: issue.createdAt.toISOString(),
      order: {
        id: issue.order.id,
        number: issue.order.number,
        label: issue.order.externalOrderLabel,
        placedAt: issue.order.placedAt?.toISOString() ?? null,
        shopDomain: issue.order.storefrontConnection?.shopDomain ?? null,
        storeName: issue.order.storefrontConnection?.displayName ?? null,
      },
    }));
  });
}

export type StorefrontOrderIssueDto = Awaited<ReturnType<typeof listOpenStorefrontOrderIssues>>[number];

const safelyCancellableJobStatuses = [
  ProductionJobStatus.QUEUED,
  ProductionJobStatus.NEEDS_REVIEW,
  ProductionJobStatus.READY,
  ProductionJobStatus.FAILED,
] as const;

function appendProviderNote(current: string | null, note: string) {
  if (current?.includes(note)) return current;
  return [current?.trim(), note].filter(Boolean).join("\n\n").slice(0, 2_000);
}

async function findShopifyOrderForLifecycle(
  transaction: Prisma.TransactionClient,
  connection: ShopifyOrderConnection,
  externalOrderId: string,
) {
  return transaction.order.findUnique({
    where: {
      storefrontConnectionId_externalOrderId: {
        storefrontConnectionId: connection.id,
        externalOrderId,
      },
    },
    include: {
      items: { select: { id: true, externalLineItemId: true, quantity: true } },
      productionJobs: {
        select: {
          id: true,
          orderItemId: true,
          status: true,
          version: true,
          internalNotes: true,
        },
      },
    },
  });
}

export async function processShopifyOrderCancellation(input: {
  connection: ShopifyOrderConnection;
  webhookEventId: string;
  cancellation: NormalizedShopifyOrderCancellation;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const order = await findShopifyOrderForLifecycle(
      transaction,
      input.connection,
      input.cancellation.externalOrderId,
    );
    if (!order) return { disposition: "ignored", code: "SHOPIFY_ORDER_NOT_IMPORTED" };
    if (
      order.tenantId !== input.connection.tenantId
      || order.source !== OrderSource.SHOPIFY
      || order.storefrontConnectionId !== input.connection.id
    ) {
      throw new ShopifyOrderRepositoryError("SHOPIFY_ORDER_TENANT_MISMATCH");
    }

    const note = "Shopify reported this order cancelled. Verify provider refund and fulfillment before further production.";
    let cancelledJobCount = 0;
    let reviewJobCount = 0;
    for (const job of order.productionJobs) {
      if (safelyCancellableJobStatuses.includes(job.status as typeof safelyCancellableJobStatuses[number])) {
        const updated = await transaction.productionJob.updateMany({
          where: { id: job.id, tenantId: input.connection.tenantId, version: job.version, status: job.status },
          data: {
            status: ProductionJobStatus.CANCELLED,
            internalNotes: appendProviderNote(job.internalNotes, note),
            lastTransitionAt: input.cancellation.cancelledAt ?? new Date(),
            version: { increment: 1 },
          },
        });
        cancelledJobCount += updated.count;
      } else if (job.status !== ProductionJobStatus.CANCELLED) {
        await transaction.productionJob.updateMany({
          where: { id: job.id, tenantId: input.connection.tenantId, version: job.version, status: job.status },
          data: {
            internalNotes: appendProviderNote(job.internalNotes, note),
            version: { increment: 1 },
          },
        });
        reviewJobCount += 1;
      }
    }

    if (reviewJobCount === 0 && order.status !== OrderStatus.COMPLETED) {
      await transaction.order.updateMany({
        where: { id: order.id, tenantId: input.connection.tenantId, status: { not: OrderStatus.COMPLETED } },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: input.cancellation.cancelledAt ?? new Date(),
          version: { increment: 1 },
        },
      });
    }
    await transaction.auditLog.create({
      data: {
        tenantId: input.connection.tenantId,
        action: "SHOPIFY_ORDER_CANCELLATION_REDUCED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          webhookEventId: input.webhookEventId,
          externalOrderId: input.cancellation.externalOrderId,
          financialStatus: input.cancellation.financialStatus,
          cancelledJobCount,
          reviewJobCount,
          historyPreserved: true,
        },
      },
    });
    return {
      disposition: reviewJobCount > 0 ? "needs_review" : "cancelled",
      orderId: order.id,
      cancelledJobCount,
      reviewJobCount,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
}

type RefundHistoryLine = { externalLineItemId: string; quantity: number };

function refundHistoryLines(metadata: Prisma.JsonValue): RefundHistoryLine[] {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];
  const value = (metadata as Record<string, unknown>).refundLines;
  if (!Array.isArray(value)) return [];
  return value.flatMap((line) => {
    if (!line || typeof line !== "object" || Array.isArray(line)) return [];
    const externalLineItemId = (line as Record<string, unknown>).externalLineItemId;
    const quantity = (line as Record<string, unknown>).quantity;
    return typeof externalLineItemId === "string" && typeof quantity === "number"
      ? [{ externalLineItemId, quantity }]
      : [];
  });
}

export async function processShopifyRefund(input: {
  connection: ShopifyOrderConnection;
  webhookEventId: string;
  refund: NormalizedShopifyRefund;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const order = await findShopifyOrderForLifecycle(
      transaction,
      input.connection,
      input.refund.externalOrderId,
    );
    if (!order) return { disposition: "ignored", code: "SHOPIFY_ORDER_NOT_IMPORTED" };
    if (
      order.tenantId !== input.connection.tenantId
      || order.source !== OrderSource.SHOPIFY
      || order.storefrontConnectionId !== input.connection.id
    ) {
      throw new ShopifyOrderRepositoryError("SHOPIFY_ORDER_TENANT_MISMATCH");
    }

    const previous = await transaction.auditLog.findMany({
      where: {
        tenantId: input.connection.tenantId,
        action: "SHOPIFY_REFUND_REDUCED",
        entityType: "Order",
        entityId: order.id,
      },
      select: { metadata: true },
    });
    const refundedByLine = new Map<string, number>();
    for (const line of [
      ...previous.flatMap(({ metadata }) => refundHistoryLines(metadata)),
      ...input.refund.lines,
    ]) {
      refundedByLine.set(
        line.externalLineItemId,
        (refundedByLine.get(line.externalLineItemId) ?? 0) + line.quantity,
      );
    }

    const jobsByItem = new Map(order.productionJobs.map((job) => [job.orderItemId, job]));
    let matchedLineCount = 0;
    let cancelledJobCount = 0;
    let reviewJobCount = 0;
    let fullyRefundedItemCount = 0;
    for (const item of order.items) {
      if (!item.externalLineItemId || !refundedByLine.has(item.externalLineItemId)) continue;
      matchedLineCount += 1;
      const refundedQuantity = refundedByLine.get(item.externalLineItemId) ?? 0;
      const fullyRefunded = refundedQuantity >= item.quantity;
      if (fullyRefunded) fullyRefundedItemCount += 1;
      const job = jobsByItem.get(item.id);
      if (!job) continue;
      const note = fullyRefunded
        ? "Shopify reported this personalized line fully refunded. Production was stopped where safe; verify fulfillment before further work."
        : "Shopify reported this personalized line partially refunded. Operator review is required before further production.";
      if (
        fullyRefunded
        && safelyCancellableJobStatuses.includes(job.status as typeof safelyCancellableJobStatuses[number])
      ) {
        const updated = await transaction.productionJob.updateMany({
          where: { id: job.id, tenantId: input.connection.tenantId, version: job.version, status: job.status },
          data: {
            status: ProductionJobStatus.CANCELLED,
            internalNotes: appendProviderNote(job.internalNotes, note),
            lastTransitionAt: input.refund.createdAt ?? new Date(),
            version: { increment: 1 },
          },
        });
        cancelledJobCount += updated.count;
      } else if (job.status !== ProductionJobStatus.CANCELLED) {
        await transaction.productionJob.updateMany({
          where: { id: job.id, tenantId: input.connection.tenantId, version: job.version, status: job.status },
          data: {
            internalNotes: appendProviderNote(job.internalNotes, note),
            version: { increment: 1 },
          },
        });
        reviewJobCount += 1;
      }
    }
    if (matchedLineCount === 0) {
      return { disposition: "ignored", code: "SHOPIFY_REFUND_HAS_NO_PERSONALIZED_LINES" };
    }

    const allPersonalizedItemsRefunded = order.items.length > 0
      && fullyRefundedItemCount === order.items.length;
    const nextPaymentStatus = allPersonalizedItemsRefunded
      ? PaymentStatus.REFUNDED
      : PaymentStatus.PARTIALLY_REFUNDED;
    await transaction.order.updateMany({
      where: { id: order.id, tenantId: input.connection.tenantId },
      data: {
        paymentStatus: nextPaymentStatus,
        ...(allPersonalizedItemsRefunded && reviewJobCount === 0 && order.status !== OrderStatus.COMPLETED
          ? { status: OrderStatus.CANCELLED, cancelledAt: input.refund.createdAt ?? new Date() }
          : {}),
        version: { increment: 1 },
      },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.connection.tenantId,
        action: "SHOPIFY_REFUND_REDUCED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          webhookEventId: input.webhookEventId,
          externalRefundId: input.refund.externalRefundId,
          refundLines: input.refund.lines,
          matchedLineCount,
          cancelledJobCount,
          reviewJobCount,
          allPersonalizedItemsRefunded,
          historyPreserved: true,
        },
      },
    });
    return {
      disposition: reviewJobCount > 0 ? "needs_review" : "refunded",
      orderId: order.id,
      paymentStatus: nextPaymentStatus,
      cancelledJobCount,
      reviewJobCount,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
}
