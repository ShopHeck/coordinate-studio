import "server-only";

import {
  DurableJobStatus,
  PrivacyRequestStatus,
  ProductionJobStatus,
  ShopifyAppSubscriptionStatus,
  ShopifyUsageEventStatus,
  StorefrontOrderIssueStatus,
} from "@prisma/client";

import { withPrismaRead } from "@/lib/db/client";

export type LaunchOperationsStatus = "healthy" | "attention" | "blocked";

export function getLaunchOperationsSummary(tenantId: string, now = new Date()) {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1_000);
  const staleWebhookCutoff = new Date(now.getTime() - 5 * 60 * 1_000);
  const staleBillingCutoff = new Date(now.getTime() - 2 * 60 * 60 * 1_000);
  return withPrismaRead(async (prisma) => {
    const [
      failedWebhooks,
      stalledWebhooks,
      durableDeadLetters,
      durableRetries,
      usageDeadLetters,
      usageRetries,
      staleUsage,
      subscriptionSyncErrors,
      staleSubscriptions,
      overduePrivacy,
      openOrderIssues,
      failedProductionJobs,
      recentWebhookFailures,
      recentDurableFailures,
      recentUsageFailures,
    ] = await Promise.all([
      prisma.webhookEvent.count({
        where: { tenantId, failedAt: { gte: dayAgo } },
      }),
      prisma.webhookEvent.count({
        where: { tenantId, processedAt: null, failedAt: null, createdAt: { lte: staleWebhookCutoff } },
      }),
      prisma.durableJob.count({ where: { tenantId, status: DurableJobStatus.DEAD_LETTER } }),
      prisma.durableJob.count({ where: { tenantId, status: DurableJobStatus.RETRY_WAIT } }),
      prisma.shopifyUsageEvent.count({ where: { tenantId, status: ShopifyUsageEventStatus.DEAD_LETTER } }),
      prisma.shopifyUsageEvent.count({ where: { tenantId, status: ShopifyUsageEventStatus.RETRY_WAIT } }),
      prisma.shopifyUsageEvent.count({
        where: {
          tenantId,
          status: { in: [ShopifyUsageEventStatus.PENDING, ShopifyUsageEventStatus.RETRY_WAIT] },
          occurredAt: { lte: staleBillingCutoff },
        },
      }),
      prisma.shopifyAppSubscription.count({
        where: { tenantId, status: ShopifyAppSubscriptionStatus.SYNC_ERROR },
      }),
      prisma.shopifyAppSubscription.count({
        where: {
          tenantId,
          status: { in: [ShopifyAppSubscriptionStatus.ACTIVE, ShopifyAppSubscriptionStatus.TRIALING] },
          lastVerifiedAt: { lte: staleBillingCutoff },
        },
      }),
      prisma.privacyRequest.count({
        where: {
          tenantId,
          dueAt: { lt: now },
          status: { notIn: [PrivacyRequestStatus.COMPLETED, PrivacyRequestStatus.LEGAL_HOLD] },
        },
      }),
      prisma.storefrontOrderIssue.count({
        where: { tenantId, status: StorefrontOrderIssueStatus.OPEN },
      }),
      prisma.productionJob.count({ where: { tenantId, status: ProductionJobStatus.FAILED } }),
      prisma.webhookEvent.findMany({
        where: { tenantId, failedAt: { not: null } },
        orderBy: { failedAt: "desc" },
        take: 5,
        select: { id: true, eventType: true, error: true, failedAt: true },
      }),
      prisma.durableJob.findMany({
        where: { tenantId, status: { in: [DurableJobStatus.RETRY_WAIT, DurableJobStatus.DEAD_LETTER] } },
        orderBy: { updatedAt: "desc" },
        take: 5,
        select: { id: true, type: true, status: true, lastErrorCode: true, updatedAt: true },
      }),
      prisma.shopifyUsageEvent.findMany({
        where: { tenantId, status: { in: [ShopifyUsageEventStatus.RETRY_WAIT, ShopifyUsageEventStatus.DEAD_LETTER] } },
        orderBy: { updatedAt: "desc" },
        take: 5,
        select: { id: true, meterHandle: true, status: true, lastErrorCode: true, updatedAt: true },
      }),
    ]);

    const blocking = failedWebhooks + stalledWebhooks + durableDeadLetters
      + usageDeadLetters + subscriptionSyncErrors + overduePrivacy;
    const warnings = durableRetries + usageRetries + staleUsage + staleSubscriptions
      + openOrderIssues + failedProductionJobs;
    const status: LaunchOperationsStatus = blocking > 0
      ? "blocked"
      : warnings > 0
        ? "attention"
        : "healthy";
    return {
      status,
      generatedAt: now.toISOString(),
      metrics: {
        failedWebhooks,
        stalledWebhooks,
        durableDeadLetters,
        durableRetries,
        usageDeadLetters,
        usageRetries,
        staleUsage,
        subscriptionSyncErrors,
        staleSubscriptions,
        overduePrivacy,
        openOrderIssues,
        failedProductionJobs,
      },
      alerts: [
        ...recentWebhookFailures.map((event) => ({
          id: event.id,
          category: "Webhook",
          label: event.eventType,
          status: "FAILED",
          errorCode: event.error ?? "WEBHOOK_PROCESSING_FAILED",
          occurredAt: event.failedAt?.toISOString() ?? now.toISOString(),
        })),
        ...recentDurableFailures.map((job) => ({
          id: job.id,
          category: "Durable job",
          label: job.type.replaceAll("_", " ").toLowerCase(),
          status: job.status,
          errorCode: job.lastErrorCode ?? "JOB_RETRY_PENDING",
          occurredAt: job.updatedAt.toISOString(),
        })),
        ...recentUsageFailures.map((event) => ({
          id: event.id,
          category: "Shopify billing event",
          label: event.meterHandle,
          status: event.status,
          errorCode: event.lastErrorCode ?? "BILLING_EVENT_RETRY_PENDING",
          occurredAt: event.updatedAt.toISOString(),
        })),
      ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 10),
    };
  });
}
