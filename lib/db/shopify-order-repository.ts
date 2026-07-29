import "server-only";

import {
  OrderSource,
  OrderStatus,
  PaymentStatus,
  Prisma,
  StorefrontDesignSessionStatus,
  StorefrontOrderIssueCode,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { createProductionJobsForPaidOrder } from "@/lib/db/production-repository";
import { approvedDesignSnapshotSchema } from "@/lib/domain/production/snapshot";
import type {
  NormalizedShopifyPaidLine,
  NormalizedShopifyPaidOrder,
} from "@/lib/domain/storefront/shopify-order";

export class ShopifyOrderRepositoryError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_ORDER_NOT_PAID"
    | "SHOPIFY_ORDER_TENANT_MISMATCH") {
    super(code);
  }
}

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
