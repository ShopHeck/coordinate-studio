import "server-only";

import {
  CartStatus,
  DurableJobType,
  OrderStatus,
  Prisma,
  PrivacyArtifactStatus,
  PrivacyRequestDisposition,
  PrivacyRequestStatus,
  PrivacyRequestTopic,
  StorefrontDesignSessionStatus,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";

function jsonObject(value: Prisma.JsonValue): Prisma.InputJsonObject {
  return value && !Array.isArray(value) && typeof value === "object"
    ? value as Prisma.InputJsonObject
    : {};
}

export async function loadPrivacyExportData(input: {
  tenantId: string;
  privacyRequestId: string;
  orderIds: string[];
  generatedAt: Date;
}) {
  return withPrismaRead(async (prisma) => {
    const request = await prisma.privacyRequest.findFirst({
      where: {
        id: input.privacyRequestId,
        tenantId: input.tenantId,
        topic: PrivacyRequestTopic.CUSTOMERS_DATA_REQUEST,
      },
      select: {
        id: true,
        provider: true,
        providerRequestId: true,
        createdAt: true,
        storefrontConnectionId: true,
      },
    });
    if (!request) throw new Error("PRIVACY_EXPORT_REQUEST_NOT_FOUND");

    const existing = await prisma.privacyArtifact.findUnique({
      where: { privacyRequestId: request.id },
    });
    if (existing?.status === PrivacyArtifactStatus.READY) {
      return { existing, artifact: null };
    }

    const orders = await prisma.order.findMany({
      where: {
        tenantId: input.tenantId,
        storefrontConnectionId: request.storefrontConnectionId,
        id: { in: input.orderIds },
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        number: true,
        source: true,
        externalOrderId: true,
        externalOrderLabel: true,
        status: true,
        paymentStatus: true,
        fulfillmentMethod: true,
        currency: true,
        subtotalCents: true,
        taxCents: true,
        shippingCents: true,
        discountCents: true,
        totalCents: true,
        customerEmail: true,
        customerName: true,
        customerPhone: true,
        shippingAddress: true,
        billingAddress: true,
        placedAt: true,
        completedAt: true,
        createdAt: true,
        items: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            productName: true,
            sku: true,
            quantity: true,
            unitPriceCents: true,
            externalLineItemId: true,
            designReference: true,
            designSnapshot: true,
            createdAt: true,
          },
        },
      },
    });

    return {
      existing: null,
      artifact: {
        schemaVersion: 1,
        request: {
          id: request.id,
          provider: request.provider,
          providerRequestId: request.providerRequestId,
          receivedAt: request.createdAt.toISOString(),
          generatedAt: input.generatedAt.toISOString(),
        },
        orders: orders.map((order) => ({
          ...order,
          placedAt: order.placedAt?.toISOString() ?? null,
          completedAt: order.completedAt?.toISOString() ?? null,
          createdAt: order.createdAt.toISOString(),
          items: order.items.map((item) => ({
            ...item,
            createdAt: item.createdAt.toISOString(),
          })),
        })),
      } satisfies Prisma.InputJsonObject,
    };
  });
}

export async function recordPrivacyArtifact(input: {
  tenantId: string;
  privacyRequestId: string;
  storagePath: string;
  checksumSha256: string;
  byteSize: number;
  expiresAt: Date;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const request = await transaction.privacyRequest.findFirst({
      where: {
        id: input.privacyRequestId,
        tenantId: input.tenantId,
        topic: PrivacyRequestTopic.CUSTOMERS_DATA_REQUEST,
      },
    });
    if (!request) throw new Error("PRIVACY_EXPORT_REQUEST_NOT_FOUND");
    const artifact = await transaction.privacyArtifact.upsert({
      where: { privacyRequestId: request.id },
      create: {
        tenantId: input.tenantId,
        privacyRequestId: request.id,
        storagePath: input.storagePath,
        checksumSha256: input.checksumSha256,
        byteSize: input.byteSize,
        expiresAt: input.expiresAt,
      },
      update: {},
    });
    await transaction.privacyRequest.update({
      where: { id: request.id },
      data: {
        evidence: {
          ...jsonObject(request.evidence),
          exportArtifactReady: true,
          exportArtifactExpiresAt: artifact.expiresAt.toISOString(),
          nextAction: "AUTHORIZED_MERCHANT_DELIVERY_REQUIRED",
        },
        lastReviewedAt: new Date(),
        version: { increment: 1 },
      },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        action: "PRIVACY_EXPORT_GENERATED",
        entityType: "PrivacyRequest",
        entityId: request.id,
        metadata: {
          artifactId: artifact.id,
          byteSize: artifact.byteSize,
          expiresAt: artifact.expiresAt.toISOString(),
        },
      },
    });
    return artifact;
  }));
}

export function loadPrivacyArtifactForDownload(input: {
  tenantId: string;
  requestId: string;
}) {
  return withPrismaRead((prisma) => prisma.privacyArtifact.findFirst({
    where: {
      tenantId: input.tenantId,
      privacyRequestId: input.requestId,
      status: PrivacyArtifactStatus.READY,
      expiresAt: { gt: new Date() },
    },
  }));
}

export function recordPrivacyArtifactDownload(input: {
  tenantId: string;
  requestId: string;
  actorUserId: string;
}) {
  return withPrisma((prisma) => prisma.auditLog.create({
    data: {
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      action: "PRIVACY_EXPORT_DOWNLOADED",
      entityType: "PrivacyRequest",
      entityId: input.requestId,
    },
  }));
}

export function loadStorefrontMediaPurge(input: {
  tenantId: string;
  privacyRequestId: string;
  connectionId: string;
}) {
  return withPrismaRead(async (prisma) => {
    const request = await prisma.privacyRequest.findFirst({
      where: {
        id: input.privacyRequestId,
        tenantId: input.tenantId,
        storefrontConnectionId: input.connectionId,
        topic: PrivacyRequestTopic.SHOP_REDACT,
      },
      select: { id: true },
    });
    if (!request) throw new Error("MEDIA_PURGE_REQUEST_NOT_FOUND");
    const assets = await prisma.storefrontMediaAsset.findMany({
      where: { tenantId: input.tenantId, connectionId: input.connectionId },
      select: { id: true, storagePath: true, publicUrl: true },
    });
    return {
      storagePaths: assets.flatMap(({ storagePath }) => storagePath ? [storagePath] : []),
      publicUrls: assets.flatMap(({ publicUrl }) => publicUrl ? [publicUrl] : []),
    };
  });
}

export function finalizeStorefrontMediaPurge(input: {
  tenantId: string;
  privacyRequestId: string;
  connectionId: string;
  publicUrls: string[];
  purgedAt: Date;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const request = await transaction.privacyRequest.findFirst({
      where: {
        id: input.privacyRequestId,
        tenantId: input.tenantId,
        storefrontConnectionId: input.connectionId,
        topic: PrivacyRequestTopic.SHOP_REDACT,
      },
    });
    if (!request) throw new Error("MEDIA_PURGE_REQUEST_NOT_FOUND");
    const profiles = await transaction.productRenderProfile.deleteMany({
      where: { tenantId: input.tenantId, storefrontMediaAsset: { connectionId: input.connectionId } },
    });
    const mockups = input.publicUrls.length
      ? await transaction.productMockup.deleteMany({ where: { imageUrl: { in: input.publicUrls } } })
      : { count: 0 };
    const media = await transaction.storefrontMediaAsset.deleteMany({
      where: { tenantId: input.tenantId, connectionId: input.connectionId },
    });
    const sessions = await transaction.storefrontDesignSession.deleteMany({
      where: { tenantId: input.tenantId, connectionId: input.connectionId },
    });
    const syncRuns = await transaction.storefrontSyncRun.deleteMany({
      where: { tenantId: input.tenantId, connectionId: input.connectionId },
    });
    const variants = await transaction.storefrontVariantLink.deleteMany({
      where: { tenantId: input.tenantId, connectionId: input.connectionId },
    });
    const products = await transaction.storefrontProductLink.deleteMany({
      where: { tenantId: input.tenantId, connectionId: input.connectionId },
    });
    const removed = profiles.count + mockups.count + media.count + sessions.count
      + syncRuns.count + variants.count + products.count;
    const canComplete = request.matchedOrderCount === 0;
    await transaction.privacyRequest.update({
      where: { id: request.id },
      data: {
        status: canComplete ? PrivacyRequestStatus.COMPLETED : PrivacyRequestStatus.REVIEW_REQUIRED,
        disposition: canComplete
          ? PrivacyRequestDisposition.SHOP_REDACTED
          : PrivacyRequestDisposition.LEGAL_RETENTION_REVIEW,
        completedAt: canComplete ? input.purgedAt : null,
        redactedRecordCount: { increment: removed },
        evidence: {
          ...jsonObject(request.evidence),
          mirroredMediaPurged: true,
          storefrontOperationalRowsPurged: removed,
          nextAction: canComplete ? "NONE" : "PRODUCTION_SNAPSHOT_RETENTION_REVIEW_REQUIRED",
        },
        version: { increment: 1 },
      },
    });
    return {
      profiles: profiles.count,
      mockups: mockups.count,
      media: media.count,
      sessions: sessions.count,
      syncRuns: syncRuns.count,
      variants: variants.count,
      products: products.count,
    };
  }));
}

export async function purgeExpiredGuestDrafts(input: {
  tenantId: string;
  cutoff: Date;
  now: Date;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const expiredCarts = await transaction.cart.updateMany({
      where: {
        tenantId: input.tenantId,
        status: { in: [CartStatus.ACTIVE, CartStatus.CHECKOUT_PENDING] },
        expiresAt: { lte: input.now },
        orders: { none: {} },
      },
      data: { status: CartStatus.EXPIRED },
    });
    const disposableCarts = await transaction.cart.findMany({
      where: {
        tenantId: input.tenantId,
        status: { in: [CartStatus.ABANDONED, CartStatus.EXPIRED] },
        updatedAt: { lte: input.cutoff },
        orders: { none: {} },
      },
      select: { id: true },
      take: 250,
    });
    if (disposableCarts.length) {
      await transaction.cart.deleteMany({
        where: { tenantId: input.tenantId, id: { in: disposableCarts.map(({ id }) => id) } },
      });
    }
    const projects = await transaction.designProject.findMany({
      where: {
        tenantId: input.tenantId,
        guestSession: { lastSeenAt: { lte: input.cutoff }, expiresAt: { lte: input.now } },
        orderItems: { none: {} },
        cartItems: { none: {} },
        OR: [
          { storefrontDesignSession: { is: null } },
          {
            storefrontDesignSession: {
              is: {
                status: StorefrontDesignSessionStatus.EXPIRED,
                expiresAt: { lte: input.cutoff },
              },
            },
          },
        ],
      },
      select: { id: true },
      take: 250,
    });
    const projectIds = projects.map(({ id }) => id);
    if (projectIds.length) {
      await transaction.storefrontDesignSession.deleteMany({
        where: { tenantId: input.tenantId, designProjectId: { in: projectIds } },
      });
      await transaction.designProject.deleteMany({
        where: {
          tenantId: input.tenantId,
          id: { in: projectIds },
          orderItems: { none: {} },
          cartItems: { none: {} },
        },
      });
    }
    const guestSessions = await transaction.guestSession.deleteMany({
      where: {
        tenantId: input.tenantId,
        lastSeenAt: { lte: input.cutoff },
        expiresAt: { lte: input.now },
        projects: { none: {} },
      },
    });
    return {
      cartsExpired: expiredCarts.count,
      cartsDeleted: disposableCarts.length,
      projectsDeleted: projectIds.length,
      guestSessionsDeleted: guestSessions.count,
    };
  }));
}

export async function loadExpiredProductionRecords(input: {
  tenantId: string;
  cutoff: Date;
}) {
  return withPrismaRead(async (prisma) => {
    const hold = await prisma.privacyRequest.findFirst({
      where: { tenantId: input.tenantId, status: PrivacyRequestStatus.LEGAL_HOLD },
      select: { id: true },
    });
    if (hold) return { legalHold: true, orders: [] };
    const orders = await prisma.order.findMany({
      where: {
        tenantId: input.tenantId,
        status: OrderStatus.COMPLETED,
        completedAt: { lte: input.cutoff },
        items: { some: {} },
        retainedItemSummaries: { none: {} },
      },
      select: {
        id: true,
        items: {
          select: {
            id: true,
            productName: true,
            sku: true,
            quantity: true,
            unitPriceCents: true,
            productionJob: {
              select: {
                productionFiles: {
                  select: { storageBucket: true, storagePath: true },
                },
              },
            },
          },
        },
      },
      take: 25,
    });
    return { legalHold: false, orders };
  });
}

export function finalizeExpiredProductionRecords(input: {
  tenantId: string;
  orderIds: string[];
  purgedAt: Date;
}) {
  if (!input.orderIds.length) return Promise.resolve({ orders: 0, items: 0 });
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const hold = await transaction.privacyRequest.findFirst({
      where: { tenantId: input.tenantId, status: PrivacyRequestStatus.LEGAL_HOLD },
      select: { id: true },
    });
    if (hold) return { orders: 0, items: 0 };
    const orders = await transaction.order.findMany({
      where: {
        tenantId: input.tenantId,
        id: { in: input.orderIds },
        status: OrderStatus.COMPLETED,
        retainedItemSummaries: { none: {} },
      },
      select: {
        id: true,
        items: {
          select: {
            id: true,
            productName: true,
            sku: true,
            quantity: true,
            unitPriceCents: true,
          },
        },
      },
    });
    const summaries = orders.flatMap((order) => order.items.map((item) => ({
      tenantId: input.tenantId,
      orderId: order.id,
      originalOrderItemId: item.id,
      productName: item.productName,
      sku: item.sku,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      purgedAt: input.purgedAt,
    })));
    if (summaries.length) {
      await transaction.retainedOrderItemSummary.createMany({
        data: summaries,
        skipDuplicates: true,
      });
    }
    const orderIds = orders.map(({ id }) => id);
    await transaction.productionJob.deleteMany({
      where: { tenantId: input.tenantId, orderId: { in: orderIds } },
    });
    await transaction.storefrontOrderIssue.deleteMany({
      where: { tenantId: input.tenantId, orderId: { in: orderIds } },
    });
    const items = await transaction.orderItem.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await transaction.order.updateMany({
      where: { tenantId: input.tenantId, id: { in: orderIds } },
      data: {
        customerEmail: null,
        customerName: null,
        customerPhone: null,
        shippingAddress: Prisma.DbNull,
        billingAddress: Prisma.DbNull,
        providerSnapshot: Prisma.DbNull,
        guestAccessTokenHash: null,
        retentionPurgedAt: input.purgedAt,
      },
    });
    return { orders: orderIds.length, items: items.count };
  }));
}

export function loadExpiredPrivacyArtifacts(input: {
  tenantId: string;
  now: Date;
}) {
  return withPrismaRead((prisma) => prisma.privacyArtifact.findMany({
    where: {
      tenantId: input.tenantId,
      status: PrivacyArtifactStatus.READY,
      expiresAt: { lte: input.now },
    },
    select: { id: true, storagePath: true },
    take: 250,
  }));
}

export function markPrivacyArtifactsDeleted(input: {
  tenantId: string;
  artifactIds: string[];
  deletedAt: Date;
}) {
  if (!input.artifactIds.length) return Promise.resolve(0);
  return withPrisma(async (prisma) => {
    const result = await prisma.privacyArtifact.updateMany({
      where: {
        tenantId: input.tenantId,
        id: { in: input.artifactIds },
        status: PrivacyArtifactStatus.READY,
      },
      data: { status: PrivacyArtifactStatus.DELETED, deletedAt: input.deletedAt },
    });
    return result.count;
  });
}

export async function purgeExpiredPrivacyEvidence(input: {
  tenantId: string;
  cutoff: Date;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const hold = await transaction.privacyRequest.findFirst({
      where: { tenantId: input.tenantId, status: PrivacyRequestStatus.LEGAL_HOLD },
      select: { id: true },
    });
    if (hold) return { legalHold: true, requests: 0, auditLogs: 0 };
    const requests = await transaction.privacyRequest.findMany({
      where: {
        tenantId: input.tenantId,
        status: PrivacyRequestStatus.COMPLETED,
        completedAt: { lte: input.cutoff },
        OR: [
          { artifact: { is: null } },
          { artifact: { is: { status: PrivacyArtifactStatus.DELETED } } },
        ],
      },
      select: {
        id: true,
        webhookEventId: true,
        topic: true,
        disposition: true,
        matchedOrderCount: true,
        redactedRecordCount: true,
        completedAt: true,
      },
      take: 250,
    });
    for (const request of requests) {
      if (!request.disposition || !request.completedAt) continue;
      const month = new Date(Date.UTC(
        request.completedAt.getUTCFullYear(),
        request.completedAt.getUTCMonth(),
        1,
      ));
      await transaction.privacyRetentionMetric.upsert({
        where: {
          tenantId_completedMonth_topic_disposition: {
            tenantId: input.tenantId,
            completedMonth: month,
            topic: request.topic,
            disposition: request.disposition,
          },
        },
        create: {
          tenantId: input.tenantId,
          completedMonth: month,
          topic: request.topic,
          disposition: request.disposition,
          requestCount: 1,
          matchedOrderCount: request.matchedOrderCount,
          redactedRowCount: request.redactedRecordCount,
        },
        update: {
          requestCount: { increment: 1 },
          matchedOrderCount: { increment: request.matchedOrderCount },
          redactedRowCount: { increment: request.redactedRecordCount },
        },
      });
    }
    const requestIds = requests.map(({ id }) => id);
    const webhookIds = requests.map(({ webhookEventId }) => webhookEventId);
    if (requestIds.length) {
      await transaction.auditLog.deleteMany({
        where: {
          tenantId: input.tenantId,
          entityType: "PrivacyRequest",
          entityId: { in: requestIds },
        },
      });
      await transaction.privacyRequest.deleteMany({
        where: { tenantId: input.tenantId, id: { in: requestIds } },
      });
      await transaction.webhookEvent.deleteMany({
        where: { tenantId: input.tenantId, id: { in: webhookIds } },
      });
    }
    const auditLogs = await transaction.auditLog.deleteMany({
      where: { tenantId: input.tenantId, createdAt: { lte: input.cutoff } },
    });
    return { legalHold: false, requests: requestIds.length, auditLogs: auditLogs.count };
  }));
}

export function countMoreRetentionWork(input: {
  tenantId: string;
  type: DurableJobType;
  guestCutoff: Date;
  productionCutoff: Date;
  evidenceCutoff: Date;
  now: Date;
}) {
  return withPrismaRead(async (prisma) => {
    if (input.type === DurableJobType.RETENTION_GUEST_DRAFTS) {
      return (await prisma.guestSession.count({
        where: {
          tenantId: input.tenantId,
          lastSeenAt: { lte: input.guestCutoff },
          expiresAt: { lte: input.now },
        },
      })) > 0;
    }
    if (input.type === DurableJobType.RETENTION_PRODUCTION_RECORDS) {
      return (await prisma.order.count({
        where: {
          tenantId: input.tenantId,
          status: OrderStatus.COMPLETED,
          completedAt: { lte: input.productionCutoff },
          items: { some: {} },
          retainedItemSummaries: { none: {} },
        },
      })) > 0;
    }
    return (await prisma.privacyRequest.count({
      where: {
        tenantId: input.tenantId,
        status: PrivacyRequestStatus.COMPLETED,
        completedAt: { lte: input.evidenceCutoff },
      },
    })) > 0;
  });
}
