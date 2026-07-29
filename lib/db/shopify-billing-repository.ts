import "server-only";

import {
  MembershipStatus,
  Prisma,
  ProductStatus,
  ShopifyAppSubscriptionStatus,
  StorefrontConnectionStatus,
  StorefrontProvider,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";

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
      status: { not: "DEAD_LETTER" as const },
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
    const [publishedProducts, staffMembers, storeLocations] = await Promise.all([
      prisma.storefrontProductLink.count({
        where: {
          tenantId,
          connectionId,
          status: "ACTIVE",
          product: { status: ProductStatus.ACTIVE, deletedAt: null },
        },
      }),
      prisma.tenantMembership.count({
        where: {
          tenantId,
          status: MembershipStatus.ACTIVE,
          role: { notIn: ["CUSTOMER", "KIOSK_DEVICE"] },
        },
      }),
      prisma.storeLocation.count({ where: { tenantId, isActive: true } }),
    ]);
    return { publishedProducts, staffMembers, storeLocations };
  });
}
