import "server-only";

import {
  DurableJobType,
  PrivacyRequestDisposition,
  PrivacyRequestStatus,
  PrivacyRequestTopic,
  Prisma,
  StorefrontConnectionStatus,
  StorefrontDesignSessionStatus,
  StorefrontLinkStatus,
  StorefrontProvider,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import {
  shopifyPrivacyDueAt,
  type NormalizedShopifyPrivacyRequest,
} from "@/lib/domain/privacy/shopify";
import type { ResolvePrivacyRequestInput } from "@/lib/domain/privacy/request";

const topicMap = {
  "customers/data_request": PrivacyRequestTopic.CUSTOMERS_DATA_REQUEST,
  "customers/redact": PrivacyRequestTopic.CUSTOMERS_REDACT,
  "shop/redact": PrivacyRequestTopic.SHOP_REDACT,
} as const;

export class PrivacyRequestRepositoryError extends Error {
  constructor(public readonly code:
    | "PRIVACY_REQUEST_NOT_FOUND"
    | "PRIVACY_REQUEST_CONFLICT"
    | "PRIVACY_REQUEST_TRANSITION_INVALID"
    | "PRIVACY_REQUEST_REVIEW_DATE_INVALID") {
    super(code);
  }
}

export function getShopifyConnectionForPrivacy(shopDomain: string) {
  return withPrismaRead((prisma) => prisma.storefrontConnection.findUnique({
    where: {
      provider_shopDomain: {
        provider: StorefrontProvider.SHOPIFY,
        shopDomain,
      },
    },
  }));
}

type PrivacyConnection = {
  id: string;
  tenantId: string;
  shopDomain: string;
  externalShopId: string | null;
};

type PrivacyReferences = {
  subjectReferenceHash: string;
  resourceReferenceHashes: string[];
};

function safeEvidence(input: {
  matchedOrderCount: number;
  mutableOrderRowsRedacted?: number;
  retainedProductionRecordCount?: number;
  pendingOperationalRecordCount?: number;
}) {
  return {
    schemaVersion: 1,
    rawWebhookStored: false,
    customerContactFieldsStoredFromShopify: false,
    matchedOrderCount: input.matchedOrderCount,
    mutableOrderRowsRedacted: input.mutableOrderRowsRedacted ?? 0,
    retainedProductionRecordCount: input.retainedProductionRecordCount ?? 0,
    pendingOperationalRecordCount: input.pendingOperationalRecordCount ?? 0,
  } satisfies Prisma.InputJsonObject;
}

export async function processShopifyPrivacyRequest(input: {
  connection: PrivacyConnection;
  webhookExternalId: string;
  request: NormalizedShopifyPrivacyRequest;
  references: PrivacyReferences;
  receivedAt?: Date;
}) {
  const receivedAt = input.receivedAt ?? new Date();
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const existingWebhook = await transaction.webhookEvent.findUnique({
      where: {
        provider_externalId: {
          provider: "shopify",
          externalId: input.webhookExternalId,
        },
      },
      include: { privacyRequest: true },
    });
    if (existingWebhook?.privacyRequest) {
      return {
        disposition: "duplicate",
        requestStatus: existingWebhook.privacyRequest.status,
      };
    }
    if (existingWebhook) throw new Error("SHOPIFY_WEBHOOK_ID_CONFLICT");

    const webhook = await transaction.webhookEvent.create({
      data: {
        tenantId: input.connection.tenantId,
        provider: "shopify",
        externalId: input.webhookExternalId,
        eventType: input.request.topic,
        payload: {
          schemaVersion: 1,
          privacyEvent: true,
          rawWebhookStored: false,
        },
      },
    });

    const requestedOrders = input.request.topic === "shop/redact"
      ? await transaction.order.findMany({
          where: {
            tenantId: input.connection.tenantId,
            storefrontConnectionId: input.connection.id,
          },
          select: {
            id: true,
            _count: { select: { items: true, productionJobs: true } },
          },
        })
      : input.request.externalOrderIds.length
      ? await transaction.order.findMany({
          where: {
            tenantId: input.connection.tenantId,
            storefrontConnectionId: input.connection.id,
            externalOrderId: { in: input.request.externalOrderIds },
          },
          select: {
            id: true,
            _count: { select: { items: true, productionJobs: true } },
          },
        })
      : [];
    const matchedOrderCount = requestedOrders.length;
    const retainedProductionRecordCount = requestedOrders.reduce(
      (total, order) => total + order._count.items + order._count.productionJobs,
      0,
    );

    const privacyRequest = await transaction.privacyRequest.create({
      data: {
        tenantId: input.connection.tenantId,
        storefrontConnectionId: input.connection.id,
        webhookEventId: webhook.id,
        topic: topicMap[input.request.topic],
        providerRequestId: input.request.providerRequestId,
        subjectReferenceHash: input.references.subjectReferenceHash,
        resourceReferenceHashes: input.references.resourceReferenceHashes,
        requestedResourceCount: input.request.externalOrderIds.length,
        matchedOrderCount,
        dueAt: shopifyPrivacyDueAt(receivedAt),
        evidence: safeEvidence({ matchedOrderCount, retainedProductionRecordCount }),
      },
    });

    let status: PrivacyRequestStatus;
    let disposition: PrivacyRequestDisposition;
    let completedAt: Date | null = null;
    let redactedRecordCount = 0;
    const legalHoldReason: string | null = null;
    let evidence: Prisma.InputJsonObject;

    if (input.request.topic === "customers/data_request") {
      status = matchedOrderCount > 0
        ? PrivacyRequestStatus.REVIEW_REQUIRED
        : PrivacyRequestStatus.COMPLETED;
      disposition = matchedOrderCount > 0
        ? PrivacyRequestDisposition.MERCHANT_EXPORT_REQUIRED
        : PrivacyRequestDisposition.NO_MATCHING_DATA;
      completedAt = matchedOrderCount > 0 ? null : receivedAt;
      evidence = {
        ...safeEvidence({ matchedOrderCount, retainedProductionRecordCount }),
        nextAction: matchedOrderCount > 0
          ? "AUTHORIZED_MERCHANT_EXPORT_REQUIRED"
          : "NONE",
      };
    } else if (input.request.topic === "customers/redact") {
      if (requestedOrders.length) {
        const mutableRedaction = await transaction.order.updateMany({
          where: {
            tenantId: input.connection.tenantId,
            storefrontConnectionId: input.connection.id,
            id: { in: requestedOrders.map(({ id }) => id) },
          },
          data: {
            customerEmail: null,
            customerName: null,
            customerPhone: null,
            shippingAddress: Prisma.DbNull,
            billingAddress: Prisma.DbNull,
          },
        });
        redactedRecordCount = mutableRedaction.count;
      }
      if (retainedProductionRecordCount > 0) {
        status = PrivacyRequestStatus.REVIEW_REQUIRED;
        disposition = PrivacyRequestDisposition.LEGAL_RETENTION_REVIEW;
        evidence = {
          ...safeEvidence({
            matchedOrderCount,
            mutableOrderRowsRedacted: redactedRecordCount,
            retainedProductionRecordCount,
          }),
          nextAction: "PRODUCTION_SNAPSHOT_RETENTION_REVIEW_REQUIRED",
        };
      } else {
        status = PrivacyRequestStatus.COMPLETED;
        disposition = matchedOrderCount > 0
          ? PrivacyRequestDisposition.REDACTED
          : PrivacyRequestDisposition.NO_MATCHING_DATA;
        completedAt = receivedAt;
        evidence = safeEvidence({
          matchedOrderCount,
          mutableOrderRowsRedacted: redactedRecordCount,
        });
      }
    } else {
      const [
        links,
        variants,
        media,
        sessions,
        syncRuns,
      ] = await Promise.all([
        transaction.storefrontProductLink.count({ where: { connectionId: input.connection.id } }),
        transaction.storefrontVariantLink.count({ where: { connectionId: input.connection.id } }),
        transaction.storefrontMediaAsset.count({ where: { connectionId: input.connection.id } }),
        transaction.storefrontDesignSession.count({ where: { connectionId: input.connection.id } }),
        transaction.storefrontSyncRun.count({ where: { connectionId: input.connection.id } }),
      ]);
      const pendingOperationalRecordCount = links + variants + media + sessions + syncRuns;

      const redactedDomain = `redacted-${input.references.subjectReferenceHash.slice(0, 20)}.myshopify.com`;
      const [
        identities,
        connection,
        productLinks,
        variantLinks,
        designSessions,
        storefrontSyncRuns,
        auditLogs,
      ] = await Promise.all([
        transaction.storefrontMerchantIdentity.deleteMany({
          where: {
            tenantId: input.connection.tenantId,
            shopDomain: input.connection.shopDomain,
          },
        }),
        transaction.storefrontConnection.updateMany({
          where: {
            id: input.connection.id,
            tenantId: input.connection.tenantId,
            provider: StorefrontProvider.SHOPIFY,
          },
          data: {
            shopDomain: redactedDomain,
            externalShopId: null,
            displayName: null,
            status: StorefrontConnectionStatus.DISCONNECTED,
            accessTokenCiphertext: "",
            refreshTokenCiphertext: null,
            tokenExpiresAt: null,
            refreshTokenExpiresAt: null,
            scopes: [],
            syncPolicy: { schemaVersion: 1, mode: "redacted" },
            disconnectedAt: receivedAt,
            version: { increment: 1 },
          },
        }),
        transaction.storefrontProductLink.updateMany({
          where: { tenantId: input.connection.tenantId, connectionId: input.connection.id },
          data: {
            status: StorefrontLinkStatus.ARCHIVED,
            externalHandle: null,
            externalUpdatedAt: null,
            lastSyncedAt: receivedAt,
          },
        }),
        transaction.storefrontVariantLink.updateMany({
          where: { tenantId: input.connection.tenantId, connectionId: input.connection.id },
          data: {
            status: StorefrontLinkStatus.ARCHIVED,
            externalUpdatedAt: null,
            lastSyncedAt: receivedAt,
          },
        }),
        transaction.storefrontDesignSession.updateMany({
          where: { tenantId: input.connection.tenantId, connectionId: input.connection.id },
          data: {
            status: StorefrontDesignSessionStatus.EXPIRED,
            expiresAt: receivedAt,
          },
        }),
        transaction.storefrontSyncRun.updateMany({
          where: { tenantId: input.connection.tenantId, connectionId: input.connection.id },
          data: {
            selection: { schemaVersion: 1, redacted: true },
            cursor: null,
            errors: Prisma.DbNull,
          },
        }),
        transaction.auditLog.updateMany({
          where: {
            tenantId: input.connection.tenantId,
            entityType: "StorefrontConnection",
            entityId: input.connection.id,
          },
          data: { metadata: { redacted: true } },
        }),
      ]);
      redactedRecordCount = identities.count
        + connection.count
        + productLinks.count
        + variantLinks.count
        + designSessions.count
        + storefrontSyncRuns.count
        + auditLogs.count;

      const requiresReview = matchedOrderCount > 0 || pendingOperationalRecordCount > 0;
      status = requiresReview
        ? PrivacyRequestStatus.REVIEW_REQUIRED
        : PrivacyRequestStatus.COMPLETED;
      disposition = requiresReview
        ? PrivacyRequestDisposition.SHOP_ERASURE_IN_PROGRESS
        : PrivacyRequestDisposition.SHOP_REDACTED;
      completedAt = requiresReview ? null : receivedAt;
      evidence = {
        ...safeEvidence({
          matchedOrderCount,
          retainedProductionRecordCount,
          pendingOperationalRecordCount,
        }),
        credentialsRevoked: true,
        merchantIdentitiesDeleted: identities.count,
        nextAction: requiresReview
          ? "PURGE_MIRRORED_MEDIA_AND_REVIEW_RETAINED_PRODUCTION_RECORDS"
          : "NONE",
      };
    }

    const updated = await transaction.privacyRequest.update({
      where: { id: privacyRequest.id },
      data: {
        status,
        disposition,
        completedAt,
        legalHoldReason,
        redactedRecordCount,
        evidence,
      },
    });
    if (
      input.request.topic === "customers/data_request"
      && matchedOrderCount > 0
    ) {
      await transaction.durableJob.create({
        data: {
          tenantId: input.connection.tenantId,
          privacyRequestId: updated.id,
          storefrontConnectionId: input.connection.id,
          type: DurableJobType.PRIVACY_EXPORT,
          idempotencyKey: `privacy-export:${updated.id}`,
          payload: {
            schemaVersion: 1,
            orderIds: requestedOrders.map(({ id }) => id),
          },
        },
      });
    }
    if (input.request.topic === "shop/redact") {
      await transaction.durableJob.create({
        data: {
          tenantId: input.connection.tenantId,
          privacyRequestId: updated.id,
          storefrontConnectionId: input.connection.id,
          type: DurableJobType.STOREFRONT_MEDIA_PURGE,
          idempotencyKey: `storefront-media-purge:${updated.id}`,
          payload: {
            schemaVersion: 1,
            connectionId: input.connection.id,
          },
        },
      });
    }
    await transaction.webhookEvent.update({
      where: { id: webhook.id },
      data: { processedAt: receivedAt },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.connection.tenantId,
        action: "PRIVACY_REQUEST_RECEIVED",
        entityType: "PrivacyRequest",
        entityId: updated.id,
        requestId: input.webhookExternalId,
        metadata: {
          topic: input.request.topic,
          status,
          disposition,
          rawWebhookStored: false,
        },
      },
    });

    return {
      disposition: disposition.toLowerCase(),
      requestStatus: status,
    };
  }));
}

export function listPrivacyRequests(
  tenantId: string,
  status?: PrivacyRequestStatus,
) {
  return withPrismaRead(async (prisma) => {
    const requests = await prisma.privacyRequest.findMany({
      where: { tenantId, status },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
      take: 100,
      select: {
        id: true,
        topic: true,
        status: true,
        disposition: true,
        providerRequestId: true,
        requestedResourceCount: true,
        matchedOrderCount: true,
        redactedRecordCount: true,
        version: true,
        dueAt: true,
        reviewAt: true,
        lastReviewedAt: true,
        completedAt: true,
        legalHoldReason: true,
        evidence: true,
        artifact: {
          select: {
            status: true,
            expiresAt: true,
          },
        },
        jobs: {
          orderBy: { createdAt: "asc" },
          select: {
            type: true,
            status: true,
            lastErrorCode: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
    });
    const now = Date.now();
    return requests.map((request) => ({
      ...request,
      dueAt: request.dueAt.toISOString(),
      reviewAt: request.reviewAt?.toISOString() ?? null,
      lastReviewedAt: request.lastReviewedAt?.toISOString() ?? null,
      completedAt: request.completedAt?.toISOString() ?? null,
      artifact: request.artifact
        ? {
            status: request.artifact.status,
            expiresAt: request.artifact.expiresAt.toISOString(),
          }
        : null,
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
      overdue: !request.completedAt && request.dueAt.getTime() < now,
    }));
  });
}

function evidenceObject(value: Prisma.JsonValue): Prisma.InputJsonObject {
  if (!value || Array.isArray(value) || typeof value !== "object") return {};
  return value as Prisma.InputJsonObject;
}

export function resolvePrivacyRequest(input: {
  tenantId: string;
  actorUserId: string;
  requestId: string;
  resolution: ResolvePrivacyRequestInput;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const request = await transaction.privacyRequest.findFirst({
      where: { id: input.requestId, tenantId: input.tenantId },
      include: {
        artifact: true,
        jobs: {
          select: { type: true, status: true },
        },
      },
    });
    if (!request) throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_NOT_FOUND");
    if (request.version !== input.resolution.expectedVersion) {
      throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_CONFLICT");
    }

    const reviewedAt = new Date();
    let data: Prisma.PrivacyRequestUpdateManyMutationInput;
    if (input.resolution.action === "PLACE_LEGAL_HOLD") {
      if (request.status !== PrivacyRequestStatus.REVIEW_REQUIRED) {
        throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_TRANSITION_INVALID");
      }
      const reviewAt = new Date(input.resolution.reviewAt);
      if (reviewAt.getTime() <= reviewedAt.getTime()) {
        throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_REVIEW_DATE_INVALID");
      }
      data = {
        status: PrivacyRequestStatus.LEGAL_HOLD,
        disposition: PrivacyRequestDisposition.LEGAL_RETENTION_REVIEW,
        legalHoldReason: input.resolution.reason,
        reviewAt,
        lastReviewedAt: reviewedAt,
        evidence: {
          ...evidenceObject(request.evidence),
          resolution: "LEGAL_HOLD",
        },
        version: { increment: 1 },
      };
    } else if (input.resolution.action === "REOPEN") {
      if (request.status !== PrivacyRequestStatus.LEGAL_HOLD) {
        throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_TRANSITION_INVALID");
      }
      data = {
        status: PrivacyRequestStatus.REVIEW_REQUIRED,
        disposition: request.topic === PrivacyRequestTopic.CUSTOMERS_DATA_REQUEST
          ? PrivacyRequestDisposition.MERCHANT_EXPORT_REQUIRED
          : request.topic === PrivacyRequestTopic.SHOP_REDACT
            ? PrivacyRequestDisposition.SHOP_ERASURE_IN_PROGRESS
            : PrivacyRequestDisposition.LEGAL_RETENTION_REVIEW,
        legalHoldReason: null,
        reviewAt: null,
        lastReviewedAt: reviewedAt,
        evidence: {
          ...evidenceObject(request.evidence),
          resolution: "REOPENED",
        },
        version: { increment: 1 },
      };
    } else {
      if (request.status !== PrivacyRequestStatus.REVIEW_REQUIRED) {
        throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_TRANSITION_INVALID");
      }
      const exportAction = input.resolution.action === "EXPORT_DELIVERED";
      if (
        (exportAction && request.topic !== PrivacyRequestTopic.CUSTOMERS_DATA_REQUEST)
        || (!exportAction && request.topic === PrivacyRequestTopic.CUSTOMERS_DATA_REQUEST)
      ) {
        throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_TRANSITION_INVALID");
      }
      if (
        exportAction
        && (
          request.artifact?.status !== "READY"
          || request.artifact.expiresAt.getTime() <= reviewedAt.getTime()
        )
      ) {
        throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_TRANSITION_INVALID");
      }
      if (
        request.topic === PrivacyRequestTopic.SHOP_REDACT
        && !request.jobs.some((job) => (
          job.type === "STOREFRONT_MEDIA_PURGE" && job.status === "SUCCEEDED"
        ))
      ) {
        throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_TRANSITION_INVALID");
      }
      data = {
        status: PrivacyRequestStatus.COMPLETED,
        disposition: exportAction
          ? PrivacyRequestDisposition.MERCHANT_EXPORT_DELIVERED
          : request.topic === PrivacyRequestTopic.SHOP_REDACT
            ? PrivacyRequestDisposition.SHOP_REDACTED
            : PrivacyRequestDisposition.REDACTED,
        completedAt: reviewedAt,
        reviewAt: null,
        lastReviewedAt: reviewedAt,
        legalHoldReason: null,
        evidence: {
          ...evidenceObject(request.evidence),
          resolution: input.resolution.action,
          operatorConfirmed: true,
        },
        version: { increment: 1 },
      };
    }

    const updated = await transaction.privacyRequest.updateMany({
      where: {
        id: request.id,
        tenantId: input.tenantId,
        version: input.resolution.expectedVersion,
      },
      data,
    });
    if (updated.count !== 1) {
      throw new PrivacyRequestRepositoryError("PRIVACY_REQUEST_CONFLICT");
    }
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "PRIVACY_REQUEST_REVIEWED",
        entityType: "PrivacyRequest",
        entityId: request.id,
        metadata: {
          action: input.resolution.action,
          expectedVersion: input.resolution.expectedVersion,
        },
      },
    });
    return transaction.privacyRequest.findUniqueOrThrow({
      where: { id: request.id },
      select: {
        id: true,
        status: true,
        disposition: true,
        version: true,
        dueAt: true,
        reviewAt: true,
        lastReviewedAt: true,
        completedAt: true,
      },
    });
  }));
}
