import "server-only";

import {
  Prisma,
  ProductStatus,
  ShopifyAppSubscriptionStatus,
  ShopifyUsageEvent,
  ShopifyUsageEventStatus,
  StorefrontConnectionStatus,
  StorefrontProvider,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { shopifyUsageRetryDelaySeconds } from "@/lib/domain/billing/shopify-app-events";

export class ShopifyBillingRepositoryError extends Error {
  constructor(public readonly code:
    | "SHOPIFY_BILLING_CONNECTION_NOT_FOUND"
    | "SHOPIFY_BILLING_CONNECTION_MISMATCH") {
    super(code);
  }
}

export function getShopifyBillingConnection(tenantId: string, shopDomain: string) {
  return withPrismaRead(async (prisma) => {
    const connection = await prisma.storefrontConnection.findFirst({
      where: {
        tenantId,
        provider: StorefrontProvider.SHOPIFY,
        shopDomain,
        status: StorefrontConnectionStatus.ACTIVE,
        disconnectedAt: null,
      },
      select: {
        id: true,
        tenantId: true,
        shopDomain: true,
        externalShopId: true,
      },
    });
    if (!connection?.externalShopId) {
      throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_NOT_FOUND");
    }
    return connection;
  });
}

export function getShopifyProductBillingTarget(tenantId: string, productId: string) {
  return withPrismaRead(async (prisma) => {
    const link = await prisma.storefrontProductLink.findFirst({
      where: {
        tenantId, productId, status: "ACTIVE",
        product: { tenantId, deletedAt: null },
        connection: { tenantId, provider: "SHOPIFY", status: "ACTIVE", disconnectedAt: null },
      },
      select: { connectionId: true, product: { select: { status: true } } },
    });
    if (!link) throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_NOT_FOUND");
    return { connectionId: link.connectionId, alreadyPublished: link.product.status === "ACTIVE" };
  });
}

export type VerifiedShopifySubscription = {
  shopId: string;
  shopDomain: string;
  billingPeriod: string;
  cancelAtEndOfCycle: boolean;
  trialEndsAt: Date | null;
  currentBillingCycle: {
    startTime: Date;
    endTime: Date;
  } | null;
  planHandle: string;
  planItems: Prisma.InputJsonValue;
  pendingUpdate: Prisma.InputJsonValue | null;
  legacySubscriptionId: string | null;
  status: "TRIALING" | "ACTIVE";
};

export function synchronizeShopifyAppSubscription(input: {
  tenantId: string;
  connectionId: string;
  externalAppId: string;
  expectedExternalShopId: string;
  subscription: VerifiedShopifySubscription | null;
  verifiedAt?: Date;
}) {
  const verifiedAt = input.verifiedAt ?? new Date();
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const connection = await transaction.storefrontConnection.findFirst({
      where: {
        id: input.connectionId,
        tenantId: input.tenantId,
        provider: StorefrontProvider.SHOPIFY,
        externalShopId: input.expectedExternalShopId,
        status: StorefrontConnectionStatus.ACTIVE,
        disconnectedAt: null,
      },
      select: { id: true, shopDomain: true, externalShopId: true },
    });
    if (!connection?.externalShopId) {
      throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_NOT_FOUND");
    }
    if (
      input.subscription
      && (
        input.subscription.shopId !== input.expectedExternalShopId
        || input.subscription.shopDomain !== connection.shopDomain
      )
    ) {
      throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_MISMATCH");
    }

    const data = input.subscription ? {
      externalShopId: input.subscription.shopId,
      status: input.subscription.status === "TRIALING"
        ? ShopifyAppSubscriptionStatus.TRIALING
        : ShopifyAppSubscriptionStatus.ACTIVE,
      planHandle: input.subscription.planHandle,
      billingPeriod: input.subscription.billingPeriod,
      cancelAtEndOfCycle: input.subscription.cancelAtEndOfCycle,
      trialEndsAt: input.subscription.trialEndsAt,
      currentPeriodStart: input.subscription.currentBillingCycle?.startTime ?? null,
      currentPeriodEnd: input.subscription.currentBillingCycle?.endTime ?? null,
      planItems: input.subscription.planItems,
      pendingUpdate: input.subscription.pendingUpdate ?? Prisma.DbNull,
      legacySubscriptionId: input.subscription.legacySubscriptionId,
      lastSyncAttemptAt: verifiedAt,
      lastVerifiedAt: verifiedAt,
      syncErrorCode: null,
    } : {
      externalShopId: input.expectedExternalShopId,
      status: ShopifyAppSubscriptionStatus.NO_ACTIVE_PLAN,
      planHandle: null,
      billingPeriod: null,
      cancelAtEndOfCycle: false,
      trialEndsAt: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      planItems: Prisma.DbNull,
      pendingUpdate: Prisma.DbNull,
      legacySubscriptionId: null,
      lastSyncAttemptAt: verifiedAt,
      lastVerifiedAt: verifiedAt,
      syncErrorCode: null,
    };

    const subscription = await transaction.shopifyAppSubscription.upsert({
      where: { storefrontConnectionId: input.connectionId },
      create: {
        tenantId: input.tenantId,
        storefrontConnectionId: input.connectionId,
        externalAppId: input.externalAppId,
        ...data,
      },
      update: {
        externalAppId: input.externalAppId,
        ...data,
        version: { increment: 1 },
      },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        action: "SHOPIFY_APP_SUBSCRIPTION_SYNCED",
        entityType: "ShopifyAppSubscription",
        entityId: subscription.id,
        metadata: {
          connectionId: input.connectionId,
          status: subscription.status,
          planHandle: subscription.planHandle,
        },
      },
    });
    return subscription;
  }, { isolationLevel: "Serializable" }));
}

export function recordShopifyAppSubscriptionSyncFailure(input: {
  tenantId: string;
  connectionId: string;
  externalAppId: string;
  externalShopId: string;
  errorCode: string;
  attemptedAt?: Date;
}) {
  const attemptedAt = input.attemptedAt ?? new Date();
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const connection = await transaction.storefrontConnection.findFirst({
      where: {
        id: input.connectionId,
        tenantId: input.tenantId,
        provider: StorefrontProvider.SHOPIFY,
        externalShopId: input.externalShopId,
      },
      select: { id: true },
    });
    if (!connection) throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_NOT_FOUND");
    return transaction.shopifyAppSubscription.upsert({
      where: { storefrontConnectionId: input.connectionId },
      create: {
        tenantId: input.tenantId,
        storefrontConnectionId: input.connectionId,
        externalAppId: input.externalAppId,
        externalShopId: input.externalShopId,
        status: ShopifyAppSubscriptionStatus.SYNC_ERROR,
        lastSyncAttemptAt: attemptedAt,
        syncErrorCode: input.errorCode.slice(0, 120),
      },
      update: {
        status: ShopifyAppSubscriptionStatus.SYNC_ERROR,
        planHandle: null,
        billingPeriod: null,
        cancelAtEndOfCycle: false,
        trialEndsAt: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        planItems: Prisma.DbNull,
        pendingUpdate: Prisma.DbNull,
        legacySubscriptionId: null,
        lastSyncAttemptAt: attemptedAt,
        lastVerifiedAt: null,
        syncErrorCode: input.errorCode.slice(0, 120),
        version: { increment: 1 },
      },
    });
  }));
}

export function getShopifyBillingWorkspace(tenantId: string, connectionId: string) {
  return withPrismaRead(async (prisma) => {
    const connection = await prisma.storefrontConnection.findFirst({
      where: {
        id: connectionId,
        tenantId,
        provider: StorefrontProvider.SHOPIFY,
      },
      select: {
        id: true,
        shopDomain: true,
        appSubscription: true,
      },
    });
    if (!connection) throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_NOT_FOUND");

    const usageWhere = {
      tenantId,
      storefrontConnectionId: connectionId,
      status: { notIn: [ShopifyUsageEventStatus.DEAD_LETTER, ShopifyUsageEventStatus.VOIDED] },
      ...(connection.appSubscription?.currentPeriodStart
        ? { occurredAt: { gte: connection.appSubscription.currentPeriodStart } }
        : {}),
    };
    const [usage, latestEvents] = await Promise.all([
      prisma.shopifyUsageEvent.aggregate({
        where: usageWhere,
        _sum: { quantity: true },
        _count: { _all: true },
      }),
      prisma.shopifyUsageEvent.findMany({
        where: { tenantId, storefrontConnectionId: connectionId },
        orderBy: { occurredAt: "desc" },
        take: 10,
        select: {
          id: true,
          meterHandle: true,
          quantity: true,
          status: true,
          occurredAt: true,
          deliveredAt: true,
          lastErrorCode: true,
        },
      }),
    ]);
    return {
      connection: { id: connection.id, shopDomain: connection.shopDomain },
      subscription: connection.appSubscription,
      usage: {
        quantity: usage._sum.quantity?.toString() ?? "0",
        eventCount: usage._count._all,
        latestEvents: latestEvents.map((event) => ({
          ...event,
          quantity: event.quantity.toString(),
        })),
      },
    };
  });
}

export function getShopifyEntitlementCounts(tenantId: string, connectionId: string) {
  return withPrismaRead(async (prisma) => {
    const connection = await prisma.storefrontConnection.findFirst({
      where: { id: connectionId, tenantId, provider: StorefrontProvider.SHOPIFY },
      select: { id: true },
    });
    if (!connection) throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_NOT_FOUND");
    const publishedProducts = await prisma.storefrontProductLink.count({
      where: {
        tenantId,
        connectionId,
        status: "ACTIVE",
        product: { status: ProductStatus.ACTIVE, deletedAt: null },
      },
    });
    return { publishedProducts };
  });
}

export type LeasedShopifyUsageEvent = ShopifyUsageEvent & {
  externalShopId: string;
};

/**
 * RETRY_WAIT doubles as a short lease while a request is in flight. The
 * availableAt timestamp keeps another worker from selecting the event, and
 * attemptCount protects completion from a stale worker after lease expiry.
 * Shopify also permanently deduplicates billing-event idempotency keys.
 */
export async function leaseNextShopifyUsageEvent(input?: {
  now?: Date;
  leaseSeconds?: number;
  eventId?: string;
  productionFileId?: string;
}) {
  const now = input?.now ?? new Date();
  const eventId = input?.eventId ?? null;
  const productionFileId = input?.productionFileId ?? null;
  const leaseExpiresAt = new Date(now.getTime() + (input?.leaseSeconds ?? 60) * 1_000);
  const uninstallBillingCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1_000);
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const rows = await transaction.$queryRaw<ShopifyUsageEvent[]>`
      WITH candidate AS (
        SELECT usage."id"
        FROM "ShopifyUsageEvent" usage
        JOIN "StorefrontConnection" connection
          ON connection."id" = usage."storefrontConnectionId"
        WHERE usage."status" IN (
            'PENDING'::"ShopifyUsageEventStatus",
            'RETRY_WAIT'::"ShopifyUsageEventStatus"
          )
          AND usage."availableAt" <= ${now}
          AND (${eventId}::uuid IS NULL OR usage."id" = ${eventId}::uuid)
          AND (${productionFileId}::uuid IS NULL OR usage."productionFileId" = ${productionFileId}::uuid)
          AND usage."attemptCount" < usage."maxAttempts"
          AND connection."provider" = 'SHOPIFY'::"StorefrontProvider"
          AND (
            (
              connection."status" = 'ACTIVE'::"StorefrontConnectionStatus"
              AND connection."disconnectedAt" IS NULL
            )
            OR (
              connection."status" = 'DISCONNECTED'::"StorefrontConnectionStatus"
              AND connection."disconnectedAt" >= ${uninstallBillingCutoff}
              AND usage."occurredAt" <= connection."disconnectedAt"
            )
          )
          AND connection."externalShopId" IS NOT NULL
        ORDER BY usage."availableAt" ASC, usage."createdAt" ASC
        FOR UPDATE OF usage SKIP LOCKED
        LIMIT 1
      )
      UPDATE "ShopifyUsageEvent" AS usage
      SET
        "status" = 'RETRY_WAIT'::"ShopifyUsageEventStatus",
        "attemptCount" = usage."attemptCount" + 1,
        "lastAttemptAt" = ${now},
        "availableAt" = ${leaseExpiresAt},
        "lastErrorCode" = NULL,
        "updatedAt" = ${now}
      FROM candidate
      WHERE usage."id" = candidate."id"
      RETURNING usage.*
    `;
    const leased = rows[0];
    if (!leased) return null;
    const connection = await transaction.storefrontConnection.findFirst({
      where: {
        id: leased.storefrontConnectionId,
        tenantId: leased.tenantId,
        provider: StorefrontProvider.SHOPIFY,
        OR: [
          { status: StorefrontConnectionStatus.ACTIVE, disconnectedAt: null },
          {
            status: StorefrontConnectionStatus.DISCONNECTED,
            disconnectedAt: { gte: uninstallBillingCutoff },
          },
        ],
      },
      select: { externalShopId: true },
    });
    if (!connection?.externalShopId) return null;
    return { ...leased, externalShopId: connection.externalShopId };
  }));
}

export function completeShopifyUsageEvent(input: {
  event: LeasedShopifyUsageEvent;
  acceptedReference: string;
  deliveredAt?: Date;
}) {
  const deliveredAt = input.deliveredAt ?? new Date();
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const updated = await transaction.shopifyUsageEvent.updateMany({
      where: {
        id: input.event.id,
        tenantId: input.event.tenantId,
        status: ShopifyUsageEventStatus.RETRY_WAIT,
        attemptCount: input.event.attemptCount,
      },
      data: {
        status: ShopifyUsageEventStatus.DELIVERED,
        providerEventId: input.acceptedReference,
        deliveredAt,
        availableAt: deliveredAt,
        lastErrorCode: null,
      },
    });
    if (updated.count !== 1) throw new Error("SHOPIFY_USAGE_EVENT_LEASE_LOST");
    await transaction.auditLog.create({
      data: {
        tenantId: input.event.tenantId,
        action: "SHOPIFY_USAGE_EVENT_ACCEPTED",
        entityType: "ShopifyUsageEvent",
        entityId: input.event.id,
        metadata: {
          meterHandle: input.event.meterHandle,
          attemptCount: input.event.attemptCount,
        },
      },
    });
  }));
}

export function failShopifyUsageEvent(input: {
  event: LeasedShopifyUsageEvent;
  errorCode: string;
  failedAt?: Date;
}) {
  const failedAt = input.failedAt ?? new Date();
  const deadLetter = input.event.attemptCount >= input.event.maxAttempts;
  const availableAt = new Date(
    failedAt.getTime() + shopifyUsageRetryDelaySeconds(input.event.attemptCount) * 1_000,
  );
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const updated = await transaction.shopifyUsageEvent.updateMany({
      where: {
        id: input.event.id,
        tenantId: input.event.tenantId,
        status: ShopifyUsageEventStatus.RETRY_WAIT,
        attemptCount: input.event.attemptCount,
      },
      data: {
        status: deadLetter
          ? ShopifyUsageEventStatus.DEAD_LETTER
          : ShopifyUsageEventStatus.RETRY_WAIT,
        availableAt,
        deliveredAt: null,
        providerEventId: null,
        lastErrorCode: input.errorCode.slice(0, 120),
      },
    });
    if (updated.count !== 1) throw new Error("SHOPIFY_USAGE_EVENT_LEASE_LOST");
    if (deadLetter) {
      await transaction.auditLog.create({
        data: {
          tenantId: input.event.tenantId,
          action: "SHOPIFY_USAGE_EVENT_DEAD_LETTERED",
          entityType: "ShopifyUsageEvent",
          entityId: input.event.id,
          metadata: {
            meterHandle: input.event.meterHandle,
            attemptCount: input.event.attemptCount,
            errorCode: input.errorCode.slice(0, 120),
          },
        },
      });
    }
    return { deadLetter, availableAt };
  }));
}

export function requeueShopifyUsageDeadLetters(input: {
  meterHandle: string;
  limit?: number;
  requeuedAt?: Date;
}) {
  const requeuedAt = input.requeuedAt ?? new Date();
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const events = await transaction.shopifyUsageEvent.findMany({
      where: {
        meterHandle: input.meterHandle,
        status: ShopifyUsageEventStatus.DEAD_LETTER,
      },
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
      take: limit,
      select: { id: true, tenantId: true, attemptCount: true },
    });

    for (const event of events) {
      const updated = await transaction.shopifyUsageEvent.updateMany({
        where: {
          id: event.id,
          tenantId: event.tenantId,
          meterHandle: input.meterHandle,
          status: ShopifyUsageEventStatus.DEAD_LETTER,
        },
        data: {
          status: ShopifyUsageEventStatus.PENDING,
          attemptCount: 0,
          availableAt: requeuedAt,
          lastAttemptAt: null,
          deliveredAt: null,
          providerEventId: null,
          lastErrorCode: null,
        },
      });
      if (updated.count !== 1) throw new Error("SHOPIFY_USAGE_EVENT_RECOVERY_RACE");
      await transaction.auditLog.create({
        data: {
          tenantId: event.tenantId,
          action: "SHOPIFY_USAGE_EVENT_REQUEUED",
          entityType: "ShopifyUsageEvent",
          entityId: event.id,
          metadata: {
            meterHandle: input.meterHandle,
            previousAttemptCount: event.attemptCount,
            reason: "PROVIDER_METER_REPAIRED",
          },
        },
      });
    }

    return { requeued: events.length, meterHandle: input.meterHandle };
  }));
}

export function voidShopifyUsageEventsForShop(input: {
  shopDomain: string;
  meterHandle: string;
  reason: "NON_BILLABLE_APP_AUTHORITY";
  voidedAt?: Date;
}) {
  const voidedAt = input.voidedAt ?? new Date();
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const connection = await transaction.storefrontConnection.findFirst({
      where: {
        provider: StorefrontProvider.SHOPIFY,
        shopDomain: input.shopDomain,
      },
      select: { id: true, tenantId: true },
    });
    if (!connection) throw new ShopifyBillingRepositoryError("SHOPIFY_BILLING_CONNECTION_NOT_FOUND");

    const events = await transaction.shopifyUsageEvent.findMany({
      where: {
        tenantId: connection.tenantId,
        storefrontConnectionId: connection.id,
        meterHandle: input.meterHandle,
        status: {
          in: [
            ShopifyUsageEventStatus.PENDING,
            ShopifyUsageEventStatus.RETRY_WAIT,
            ShopifyUsageEventStatus.DEAD_LETTER,
          ],
        },
      },
      select: { id: true, status: true, attemptCount: true },
    });

    for (const event of events) {
      const updated = await transaction.shopifyUsageEvent.updateMany({
        where: {
          id: event.id,
          tenantId: connection.tenantId,
          status: event.status,
        },
        data: {
          status: ShopifyUsageEventStatus.VOIDED,
          availableAt: voidedAt,
          deliveredAt: null,
          providerEventId: null,
          lastErrorCode: input.reason,
        },
      });
      if (updated.count !== 1) throw new Error("SHOPIFY_USAGE_EVENT_VOID_RACE");
      await transaction.auditLog.create({
        data: {
          tenantId: connection.tenantId,
          action: "SHOPIFY_USAGE_EVENT_VOIDED",
          entityType: "ShopifyUsageEvent",
          entityId: event.id,
          metadata: {
            meterHandle: input.meterHandle,
            previousStatus: event.status,
            previousAttemptCount: event.attemptCount,
            reason: input.reason,
          },
        },
      });
    }

    return { voided: events.length, meterHandle: input.meterHandle };
  }));
}

export function listShopifySubscriptionsDueForSync(input?: {
  now?: Date;
  staleMinutes?: number;
  limit?: number;
}) {
  const now = input?.now ?? new Date();
  const cutoff = new Date(now.getTime() - (input?.staleMinutes ?? 60) * 60 * 1_000);
  return withPrismaRead((prisma) => prisma.storefrontConnection.findMany({
    where: {
      provider: StorefrontProvider.SHOPIFY,
      status: StorefrontConnectionStatus.ACTIVE,
      disconnectedAt: null,
      externalShopId: { not: null },
      OR: [
        { appSubscription: null },
        { appSubscription: { status: ShopifyAppSubscriptionStatus.SYNC_ERROR } },
        { appSubscription: { lastSyncAttemptAt: { lte: cutoff } } },
      ],
    },
    orderBy: { updatedAt: "asc" },
    take: Math.min(input?.limit ?? 10, 25),
    select: {
      id: true,
      tenantId: true,
      shopDomain: true,
    },
  }));
}
