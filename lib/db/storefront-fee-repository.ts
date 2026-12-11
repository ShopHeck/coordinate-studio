import "server-only";

import type { Prisma } from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import {
  parsePersonalizationFeeConfig,
  SHOPIFY_PERSONALIZATION_FEE_FLAG,
  type PersonalizationFeeConfig,
} from "@/lib/domain/storefront/personalization-fee";

type Reader = Pick<Prisma.TransactionClient, "featureFlag">;

/** Active fee for a connection, or null. Tenant comes from trusted server context. */
export async function readPersonalizationFee(prisma: Reader, tenantId: string, connectionId: string) {
  const flag = await prisma.featureFlag.findUnique({
    where: { tenantId_key: { tenantId, key: SHOPIFY_PERSONALIZATION_FEE_FLAG } },
    select: { enabled: true, config: true },
  });
  const config = parsePersonalizationFeeConfig(flag?.enabled, flag?.config);
  return config && config.connectionId === connectionId ? config : null;
}

export function getPersonalizationFee(tenantId: string, connectionId: string) {
  return withPrismaRead((prisma) => readPersonalizationFee(prisma, tenantId, connectionId));
}

export function setPersonalizationFee(input: {
  tenantId: string;
  actorUserId: string;
  connectionId: string;
  config: PersonalizationFeeConfig | null;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const enabled = input.config !== null;
    const config = (input.config ?? { schemaVersion: 1, connectionId: input.connectionId }) as Prisma.InputJsonObject;
    const flag = await transaction.featureFlag.upsert({
      where: { tenantId_key: { tenantId: input.tenantId, key: SHOPIFY_PERSONALIZATION_FEE_FLAG } },
      create: { tenantId: input.tenantId, key: SHOPIFY_PERSONALIZATION_FEE_FLAG, enabled, config },
      update: { enabled, config },
      select: { id: true },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: enabled ? "SHOPIFY_PERSONALIZATION_FEE_SET" : "SHOPIFY_PERSONALIZATION_FEE_CLEARED",
        entityType: "FeatureFlag",
        entityId: flag.id,
        metadata: {
          key: SHOPIFY_PERSONALIZATION_FEE_FLAG,
          connectionId: input.connectionId,
          externalVariantId: input.config?.externalVariantId ?? null,
          priceAmount: input.config?.priceAmount ?? null,
          currency: input.config?.currency ?? null,
        },
      },
    });
    return input.config;
  }));
}
