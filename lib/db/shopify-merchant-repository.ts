import "server-only";

import {
  MembershipRole,
  MembershipStatus,
  Prisma,
  ProductStatus,
  StorefrontProvider,
  TenantStatus,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import {
  storefrontStarterMaterials,
  storefrontStarterTemplates,
} from "@/lib/domain/catalog/starter-kit";
import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";

export class ShopifyMerchantRepositoryError extends Error {
  constructor(public readonly code: "SHOPIFY_TENANT_UNAVAILABLE") {
    super(code);
  }
}

async function loadMerchant(
  prisma: Prisma.TransactionClient,
  shopDomain: string,
  externalUserId: string,
) {
  const identity = await prisma.storefrontMerchantIdentity.findUnique({
    where: { shopDomain_externalUserId: { shopDomain, externalUserId } },
    select: {
      id: true,
      tenantId: true,
      userId: true,
      shopDomain: true,
      externalUserId: true,
      accountOwner: true,
      lastSeenAt: true,
      tenant: { select: { id: true, slug: true, name: true, status: true, deletedAt: true } },
      user: { select: { id: true, email: true, displayName: true, deletedAt: true } },
    },
  });
  if (!identity) return null;
  const [membership, connection] = await Promise.all([
    prisma.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId: identity.tenantId, userId: identity.userId } },
      select: { id: true, role: true, status: true },
    }),
    prisma.storefrontConnection.findUnique({
      where: { provider_shopDomain: { provider: StorefrontProvider.SHOPIFY, shopDomain } },
      select: {
        id: true,
        tenantId: true,
        shopDomain: true,
        displayName: true,
        status: true,
        externalShopId: true,
        scopes: true,
        apiVersion: true,
        tokenExpiresAt: true,
        refreshTokenExpiresAt: true,
        disconnectedAt: true,
      },
    }),
  ]);
  return { ...identity, membership, connection };
}

export function getShopifyMerchantIdentity(shopDomain: string, externalUserId: string) {
  return withPrismaRead((prisma) => prisma.$transaction((transaction) => (
    loadMerchant(transaction, shopDomain, externalUserId)
  )));
}

export function touchShopifyMerchantIdentity(input: {
  tenantId: string;
  shopDomain: string;
  externalUserId: string;
}) {
  return withPrisma((prisma) => prisma.storefrontMerchantIdentity.updateMany({
    where: {
      tenantId: input.tenantId,
      shopDomain: input.shopDomain,
      externalUserId: input.externalUserId,
    },
    data: { lastSeenAt: new Date() },
  }));
}

export function ensureShopifyCalibrationDefaults(tenantId: string) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const tenant = await transaction.tenant.findFirst({
      where: {
        id: tenantId,
        deletedAt: null,
        status: { in: [TenantStatus.TRIAL, TenantStatus.ACTIVE] },
      },
      select: { id: true },
    });
    if (!tenant) throw new ShopifyMerchantRepositoryError("SHOPIFY_TENANT_UNAVAILABLE");

    for (const material of storefrontStarterMaterials) {
      await transaction.material.upsert({
        where: {
          tenantId_code: {
            tenantId,
            code: material.code,
          },
        },
        update: {},
        create: {
          tenantId,
          code: material.code,
          name: material.name,
          description: "Starter material label. Confirm production settings before engraving.",
        },
      });
    }
    // Seed each starter once. Merchants edit (bumping the version) or archive them, so
    // look up by slug across every version and status rather than by version 1.
    for (const template of storefrontStarterTemplates) {
      const existing = await transaction.designTemplate.findFirst({
        where: { tenantId, slug: template.slug },
        select: { id: true },
      });
      if (existing) continue;
      await transaction.designTemplate.create({
        data: {
          tenantId,
          slug: template.slug,
          name: template.name,
          description: template.description,
          version: 1,
          status: ProductStatus.ACTIVE,
          canvasDefinition: builtinTemplateDefinition(template.slug) as unknown as Prisma.InputJsonObject,
        },
      });
    }
  }));
}

export async function provisionShopifyMerchantIdentity(input: {
  shopDomain: string;
  externalUserId: string;
  tenantSlug: string;
  shopName: string;
  currency: string;
  displayName: string | null;
  accountOwner: boolean;
}) {
  try {
    return await withPrisma((prisma) => prisma.$transaction(async (transaction) => {
      const existing = await loadMerchant(transaction, input.shopDomain, input.externalUserId);
      if (existing) {
        if (
          existing.tenant.deletedAt
          || (existing.tenant.status !== TenantStatus.TRIAL && existing.tenant.status !== TenantStatus.ACTIVE)
        ) {
          throw new ShopifyMerchantRepositoryError("SHOPIFY_TENANT_UNAVAILABLE");
        }
        await transaction.storefrontMerchantIdentity.update({
          where: { id: existing.id },
          data: { accountOwner: existing.accountOwner || input.accountOwner, lastSeenAt: new Date() },
        });
        if (input.displayName && !existing.user.displayName) {
          await transaction.user.update({ where: { id: existing.userId }, data: { displayName: input.displayName } });
        }
        if (input.accountOwner && existing.membership?.role === MembershipRole.ADMINISTRATOR) {
          await transaction.tenantMembership.update({
            where: { id: existing.membership.id },
            data: { role: MembershipRole.BUSINESS_OWNER },
          });
        }
        return loadMerchant(transaction, input.shopDomain, input.externalUserId);
      }

      const existingConnection = await transaction.storefrontConnection.findUnique({
        where: { provider_shopDomain: { provider: StorefrontProvider.SHOPIFY, shopDomain: input.shopDomain } },
        select: { tenantId: true },
      });
      const tenant = existingConnection
        ? await transaction.tenant.findFirst({
          where: { id: existingConnection.tenantId, deletedAt: null, status: { in: [TenantStatus.TRIAL, TenantStatus.ACTIVE] } },
        })
        : await transaction.tenant.create({
          data: {
            slug: input.tenantSlug,
            name: input.shopName,
            status: TenantStatus.TRIAL,
            defaultCurrency: input.currency,
          },
        });
      if (!tenant) throw new ShopifyMerchantRepositoryError("SHOPIFY_TENANT_UNAVAILABLE");

      const activeStaffCount = await transaction.tenantMembership.count({
        where: {
          tenantId: tenant.id,
          status: MembershipStatus.ACTIVE,
          role: { in: [MembershipRole.BUSINESS_OWNER, MembershipRole.ADMINISTRATOR] },
        },
      });
      const role = input.accountOwner || activeStaffCount === 0
        ? MembershipRole.BUSINESS_OWNER
        : MembershipRole.ADMINISTRATOR;
      const user = await transaction.user.create({
        data: { email: null, displayName: input.displayName },
      });
      await transaction.tenantMembership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role,
          status: MembershipStatus.ACTIVE,
          joinedAt: new Date(),
        },
      });
      const identity = await transaction.storefrontMerchantIdentity.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          shopDomain: input.shopDomain,
          externalUserId: input.externalUserId,
          accountOwner: input.accountOwner,
        },
      });
      await transaction.auditLog.create({
        data: {
          tenantId: tenant.id,
          actorUserId: user.id,
          action: "SHOPIFY_MERCHANT_IDENTITY_PROVISIONED",
          entityType: "StorefrontMerchantIdentity",
          entityId: identity.id,
          metadata: { shopDomain: input.shopDomain, role },
        },
      });
      return loadMerchant(transaction, input.shopDomain, input.externalUserId);
    }));
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const resolved = await getShopifyMerchantIdentity(input.shopDomain, input.externalUserId);
    if (!resolved) throw error;
    return resolved;
  }
}
