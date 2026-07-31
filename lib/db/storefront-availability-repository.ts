import "server-only";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG } from "@/lib/domain/storefront/availability";

export function getStorefrontAvailability(tenantId: string) {
  return withPrismaRead(async (prisma) => {
    const flag = await prisma.featureFlag.findUnique({
      where: {
        tenantId_key: {
          tenantId,
          key: SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG,
        },
      },
      select: { enabled: true, updatedAt: true },
    });
    return {
      enabled: flag?.enabled ?? true,
      updatedAt: flag?.updatedAt.toISOString() ?? null,
    };
  });
}

export function setStorefrontAvailability(input: {
  tenantId: string;
  actorUserId: string;
  enabled: boolean;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: {
        tenantId_key: {
          tenantId: input.tenantId,
          key: SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG,
        },
      },
      create: {
        tenantId: input.tenantId,
        key: SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG,
        enabled: input.enabled,
        config: { schemaVersion: 1 },
      },
      update: { enabled: input.enabled },
      select: { id: true, enabled: true, updatedAt: true },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: input.enabled
          ? "SHOPIFY_STOREFRONT_PERSONALIZATION_RESUMED"
          : "SHOPIFY_STOREFRONT_PERSONALIZATION_PAUSED",
        entityType: "FeatureFlag",
        entityId: flag.id,
        metadata: {
          key: SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG,
          enabled: input.enabled,
        },
      },
    });
    return {
      enabled: flag.enabled,
      updatedAt: flag.updatedAt.toISOString(),
    };
  }));
}
