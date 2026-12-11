import "server-only";

import {
  Prisma,
  ProductRenderProfileStatus,
  ProductStatus,
  StorefrontConnectionStatus,
  StorefrontLinkStatus,
  StorefrontMediaStatus,
  StorefrontProvider,
  StorefrontSyncStatus,
} from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import {
  evaluateProductPublicationReadiness,
  MAX_ADDITIONAL_ENGRAVING_AREAS,
  storefrontEngravingAreaRecordSchema,
  type StorefrontCalibrationInput,
} from "@/lib/domain/catalog/calibration";
import { resolveTemplateDefinition, templateEngravesLocation } from "@/lib/domain/design/template-definition";
import { catalogRenderTransformSchema } from "@/lib/domain/catalog/render-profile";
import { moneyToMinorUnits, shopifyNumericId, type NormalizedStorefrontProduct } from "@/lib/domain/storefront/product";

const syncSelectionSchemaVersion = 1;

export type ShopifyConnectionRecord = Awaited<ReturnType<typeof getShopifyConnection>>;

export class StorefrontCalibrationRepositoryError extends Error {
  constructor(
    public readonly code:
      | "STOREFRONT_CALIBRATION_NOT_FOUND"
      | "STOREFRONT_CALIBRATION_CONFLICT"
      | "STOREFRONT_MEDIA_NOT_READY"
      | "STOREFRONT_MATERIAL_NOT_FOUND"
      | "STOREFRONT_TEMPLATE_NOT_FOUND"
      | "STOREFRONT_TEMPLATE_INCOMPATIBLE"
      | "STOREFRONT_CALIBRATION_INCOMPLETE"
      | "SHOPIFY_PLAN_LIMIT_REACHED"
      | "STOREFRONT_PUBLICATION_NOT_READY",
    public readonly details?: unknown,
  ) {
    super(code);
  }
}

export function listShopifyConnections(tenantId: string) {
  return withPrismaRead((prisma) => prisma.storefrontConnection.findMany({
    where: { tenantId, provider: StorefrontProvider.SHOPIFY },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      shopDomain: true,
      displayName: true,
      status: true,
      scopes: true,
      apiVersion: true,
      lastSyncAt: true,
      lastWebhookAt: true,
      tokenExpiresAt: true,
      _count: { select: { productLinks: true } },
    },
  }));
}

export function getShopifyConnection(tenantId: string, connectionId: string) {
  return withPrismaRead((prisma) => prisma.storefrontConnection.findFirst({
    where: { id: connectionId, tenantId, provider: StorefrontProvider.SHOPIFY, disconnectedAt: null },
  }));
}

export function getShopifyConnectionByDomain(shopDomain: string) {
  return withPrismaRead(async (prisma) => {
    const connection = await prisma.storefrontConnection.findUnique({
      where: { provider_shopDomain: { provider: StorefrontProvider.SHOPIFY, shopDomain } },
    });
    return connection?.disconnectedAt ? null : connection;
  });
}

export function upsertShopifyConnection(input: {
  tenantId: string;
  actorUserId: string;
  shopDomain: string;
  externalShopId: string;
  displayName: string;
  accessTokenCiphertext: string;
  refreshTokenCiphertext: string;
  tokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
  scopes: string[];
  apiVersion: string;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const connection = await transaction.storefrontConnection.upsert({
      where: { tenantId_provider_shopDomain: { tenantId: input.tenantId, provider: StorefrontProvider.SHOPIFY, shopDomain: input.shopDomain } },
      create: {
        tenantId: input.tenantId,
        provider: StorefrontProvider.SHOPIFY,
        shopDomain: input.shopDomain,
        externalShopId: input.externalShopId,
        displayName: input.displayName,
        status: StorefrontConnectionStatus.ACTIVE,
        accessTokenCiphertext: input.accessTokenCiphertext,
        refreshTokenCiphertext: input.refreshTokenCiphertext,
        tokenExpiresAt: input.tokenExpiresAt,
        refreshTokenExpiresAt: input.refreshTokenExpiresAt,
        scopes: input.scopes,
        apiVersion: input.apiVersion,
        syncPolicy: { schemaVersion: 1, mode: "selected-products", mirrorMedia: true },
      },
      update: {
        externalShopId: input.externalShopId,
        displayName: input.displayName,
        status: StorefrontConnectionStatus.ACTIVE,
        accessTokenCiphertext: input.accessTokenCiphertext,
        refreshTokenCiphertext: input.refreshTokenCiphertext,
        tokenExpiresAt: input.tokenExpiresAt,
        refreshTokenExpiresAt: input.refreshTokenExpiresAt,
        scopes: input.scopes,
        apiVersion: input.apiVersion,
        disconnectedAt: null,
        version: { increment: 1 },
      },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "STOREFRONT_SHOPIFY_CONNECTED",
        entityType: "StorefrontConnection",
        entityId: connection.id,
        metadata: { shopDomain: input.shopDomain, scopes: input.scopes, apiVersion: input.apiVersion },
      },
    });
    return connection;
  }));
}

export async function rotateShopifyTokens(input: {
  tenantId: string;
  connectionId: string;
  expectedVersion: number;
  accessTokenCiphertext: string;
  refreshTokenCiphertext: string;
  tokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
  scopes: string[];
}) {
  return withPrisma(async (prisma) => {
    const result = await prisma.storefrontConnection.updateMany({
      where: {
        id: input.connectionId,
        tenantId: input.tenantId,
        provider: StorefrontProvider.SHOPIFY,
        status: StorefrontConnectionStatus.ACTIVE,
        version: input.expectedVersion,
      },
      data: {
        accessTokenCiphertext: input.accessTokenCiphertext,
        refreshTokenCiphertext: input.refreshTokenCiphertext,
        tokenExpiresAt: input.tokenExpiresAt,
        refreshTokenExpiresAt: input.refreshTokenExpiresAt,
        scopes: input.scopes,
        version: { increment: 1 },
      },
    });
    return result.count === 1;
  });
}

export function markShopifyConnectionReauthRequired(tenantId: string, connectionId: string) {
  return withPrisma((prisma) => prisma.storefrontConnection.updateMany({
    where: { id: connectionId, tenantId, provider: StorefrontProvider.SHOPIFY },
    data: { status: StorefrontConnectionStatus.REAUTH_REQUIRED, version: { increment: 1 } },
  }));
}

export function startStorefrontSync(input: {
  tenantId: string;
  connectionId: string;
  idempotencyKey: string;
  productIds: string[];
}) {
  return withPrisma((prisma) => prisma.storefrontSyncRun.upsert({
    where: { tenantId_idempotencyKey: { tenantId: input.tenantId, idempotencyKey: input.idempotencyKey } },
    create: {
      tenantId: input.tenantId,
      connectionId: input.connectionId,
      idempotencyKey: input.idempotencyKey,
      status: StorefrontSyncStatus.QUEUED,
      selection: { schemaVersion: syncSelectionSchemaVersion, productIds: input.productIds },
    },
    update: {},
  }));
}

export function claimStorefrontSync(tenantId: string, connectionId: string, syncRunId: string) {
  return withPrisma((prisma) => prisma.storefrontSyncRun.updateMany({
    where: { id: syncRunId, tenantId, connectionId, status: StorefrontSyncStatus.QUEUED },
    data: { status: StorefrontSyncStatus.RUNNING, startedAt: new Date() },
  }));
}

export function getStorefrontSync(tenantId: string, syncRunId: string) {
  return withPrismaRead((prisma) => prisma.storefrontSyncRun.findFirst({
    where: { id: syncRunId, tenantId },
    select: {
      id: true, connectionId: true, status: true, importedCount: true, skippedCount: true, failedCount: true,
      errors: true, startedAt: true, completedAt: true, createdAt: true, updatedAt: true,
    },
  }));
}

export function completeStorefrontSync(input: {
  tenantId: string;
  connectionId: string;
  syncRunId: string;
  importedCount: number;
  skippedCount: number;
  failedCount: number;
  errors: Array<{ externalProductId: string; code: string }>;
}) {
  const status = input.failedCount === 0
    ? StorefrontSyncStatus.SUCCEEDED
    : input.importedCount > 0
      ? StorefrontSyncStatus.PARTIAL
      : StorefrontSyncStatus.FAILED;
  return withPrisma(async (prisma) => prisma.$transaction([
    prisma.storefrontSyncRun.updateMany({
      where: { id: input.syncRunId, tenantId: input.tenantId, connectionId: input.connectionId },
      data: {
        status,
        importedCount: input.importedCount,
        skippedCount: input.skippedCount,
        failedCount: input.failedCount,
        errors: input.errors as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    }),
    prisma.storefrontConnection.updateMany({
      where: { id: input.connectionId, tenantId: input.tenantId },
      data: { lastSyncAt: new Date() },
    }),
  ]));
}

export type PendingStorefrontMedia = {
  id: string;
  tenantId: string;
  connectionId: string;
  externalMediaId: string;
  sourceUrl: string;
};

function variantSku(sourceSku: string, externalVariantId: string) {
  const normalized = sourceSku.trim().replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64);
  const suffix = shopifyNumericId(externalVariantId);
  return `${normalized || "SHOPIFY"}-${suffix}`;
}

export function upsertImportedShopifyProduct(input: {
  tenantId: string;
  connectionId: string;
  actorUserId: string | null;
  currency: string;
  product: NormalizedStorefrontProduct;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const existingLink = await transaction.storefrontProductLink.findUnique({
      where: { connectionId_externalProductId: { connectionId: input.connectionId, externalProductId: input.product.id } },
      include: { product: true },
    });
    if (existingLink && existingLink.tenantId !== input.tenantId) throw new Error("STOREFRONT_TENANT_MISMATCH");
    const firstPrice = moneyToMinorUnits(input.product.variants[0].price, input.currency);
    const metadata = {
      schemaVersion: 1,
      source: "shopify",
      externalProductId: input.product.id,
      vendor: input.product.vendor,
      productType: input.product.productType,
      sourceStatus: input.product.status,
      needsProductionSetup: true,
    } satisfies Prisma.InputJsonObject;
    const product = existingLink
      ? existingLink.product.status === ProductStatus.DRAFT || existingLink.product.status === ProductStatus.ARCHIVED
        ? await transaction.product.update({
            where: { id: existingLink.productId },
            data: { name: input.product.title, description: input.product.description || null, status: ProductStatus.DRAFT, basePriceCents: firstPrice, currency: input.currency, metadata },
          })
        : existingLink.product
      : await transaction.product.create({
          data: {
            tenantId: input.tenantId,
            slug: `shopify-${shopifyNumericId(input.product.id)}`,
            name: input.product.title,
            sku: `SHOPIFY-${shopifyNumericId(input.product.id)}`,
            description: input.product.description || null,
            status: ProductStatus.DRAFT,
            basePriceCents: firstPrice,
            currency: input.currency,
            metadata,
          },
        });

    await transaction.storefrontProductLink.upsert({
      where: { connectionId_externalProductId: { connectionId: input.connectionId, externalProductId: input.product.id } },
      create: {
        tenantId: input.tenantId,
        connectionId: input.connectionId,
        productId: product.id,
        externalProductId: input.product.id,
        externalHandle: input.product.handle,
        externalUpdatedAt: input.product.updatedAt,
      },
      update: {
        externalHandle: input.product.handle,
        externalUpdatedAt: input.product.updatedAt,
        lastSyncedAt: new Date(),
        status: StorefrontLinkStatus.ACTIVE,
      },
    });

    const variantIdsByImageUrl = new Map<string, string>();
    for (const sourceVariant of input.product.variants) {
      const currentLink = await transaction.storefrontVariantLink.findUnique({
        where: { connectionId_externalVariantId: { connectionId: input.connectionId, externalVariantId: sourceVariant.id } },
        include: { productVariant: true },
      });
      if (currentLink && currentLink.tenantId !== input.tenantId) throw new Error("STOREFRONT_TENANT_MISMATCH");
      const variantMetadata = {
        schemaVersion: 1,
        source: "shopify",
        externalVariantId: sourceVariant.id,
        sourceSku: sourceVariant.sku,
        selectedOptions: sourceVariant.selectedOptions,
        needsEngravingGeometry: true,
      } satisfies Prisma.InputJsonObject;
      const commercial = {
        name: sourceVariant.title,
        priceCents: moneyToMinorUnits(sourceVariant.price, input.currency),
        compareAtCents: sourceVariant.compareAtPrice ? moneyToMinorUnits(sourceVariant.compareAtPrice, input.currency) : null,
        metadata: variantMetadata,
      };
      const productVariant = currentLink
        ? product.status === ProductStatus.DRAFT
          ? await transaction.productVariant.update({ where: { id: currentLink.productVariantId }, data: commercial })
          : currentLink.productVariant
        : await transaction.productVariant.create({
            data: { productId: product.id, sku: variantSku(sourceVariant.sku, sourceVariant.id), ...commercial },
          });
      await transaction.storefrontVariantLink.upsert({
        where: { connectionId_externalVariantId: { connectionId: input.connectionId, externalVariantId: sourceVariant.id } },
        create: {
          tenantId: input.tenantId,
          connectionId: input.connectionId,
          productVariantId: productVariant.id,
          externalVariantId: sourceVariant.id,
          externalUpdatedAt: sourceVariant.updatedAt,
        },
        update: { externalUpdatedAt: sourceVariant.updatedAt, lastSyncedAt: new Date(), status: StorefrontLinkStatus.ACTIVE },
      });
      if (sourceVariant.image) variantIdsByImageUrl.set(sourceVariant.image.url, productVariant.id);
    }

    const sourceImages = new Map(input.product.images.map((image) => [image.id, image]));
    for (const variant of input.product.variants) {
      if (variant.image && ![...sourceImages.values()].some((image) => image.url === variant.image?.url)) {
        sourceImages.set(variant.image.id, variant.image);
      }
    }
    const pendingMedia: PendingStorefrontMedia[] = [];
    for (const image of sourceImages.values()) {
      const latest = await transaction.storefrontMediaAsset.findFirst({
        where: { connectionId: input.connectionId, externalMediaId: image.id },
        orderBy: { version: "desc" },
      });
      if (latest?.sourceUrl === image.url) {
        if (latest.status !== StorefrontMediaStatus.READY) pendingMedia.push({
          id: latest.id, tenantId: input.tenantId, connectionId: input.connectionId, externalMediaId: image.id, sourceUrl: image.url,
        });
        continue;
      }
      const asset = await transaction.storefrontMediaAsset.create({
        data: {
          tenantId: input.tenantId,
          connectionId: input.connectionId,
          productId: product.id,
          productVariantId: variantIdsByImageUrl.get(image.url) ?? null,
          externalMediaId: image.id,
          sourceUrl: image.url,
          widthPx: image.width,
          heightPx: image.height,
          altText: image.altText,
          version: (latest?.version ?? 0) + 1,
          status: StorefrontMediaStatus.PENDING,
        },
      });
      pendingMedia.push({ id: asset.id, tenantId: input.tenantId, connectionId: input.connectionId, externalMediaId: image.id, sourceUrl: image.url });
    }
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: existingLink ? "STOREFRONT_PRODUCT_REFRESHED" : "STOREFRONT_PRODUCT_IMPORTED",
        entityType: "Product",
        entityId: product.id,
        metadata: { connectionId: input.connectionId, externalProductId: input.product.id, draft: product.status === ProductStatus.DRAFT },
      },
    });
    return { productId: product.id, pendingMedia };
  }));
}

export function markStorefrontMediaReady(input: {
  tenantId: string;
  assetId: string;
  storagePath: string;
  publicUrl: string;
  checksum: string;
  contentType: string;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const asset = await transaction.storefrontMediaAsset.findFirst({
      where: { id: input.assetId, tenantId: input.tenantId },
      include: { product: { include: { variants: { where: { isActive: true }, select: { id: true } } } } },
    });
    if (!asset) throw new Error("STOREFRONT_MEDIA_NOT_FOUND");
    await transaction.storefrontMediaAsset.update({
      where: { id: asset.id },
      data: {
        storagePath: input.storagePath,
        publicUrl: input.publicUrl,
        checksum: input.checksum,
        contentType: input.contentType,
        status: StorefrontMediaStatus.READY,
        errorCode: null,
      },
    });
    const mockupName = `Shopify source ${shopifyNumericId(asset.externalMediaId)}`;
    const existingMockup = await transaction.productMockup.findFirst({
      where: { productId: asset.productId, productVariantId: asset.productVariantId, name: mockupName },
    });
    const transform = { schemaVersion: 1, status: "needs-calibration", mediaAssetId: asset.id } satisfies Prisma.InputJsonObject;
    if (existingMockup) {
      await transaction.productMockup.update({
        where: { id: existingMockup.id },
        data: { imageUrl: input.publicUrl, widthPx: asset.widthPx, heightPx: asset.heightPx, transform },
      });
    } else {
      await transaction.productMockup.create({
        data: {
          productId: asset.productId,
          productVariantId: asset.productVariantId,
          name: mockupName,
          imageUrl: input.publicUrl,
          widthPx: asset.widthPx,
          heightPx: asset.heightPx,
          transform,
        },
      });
    }
    const variantIds = asset.productVariantId ? [asset.productVariantId] : asset.product.variants.map((variant) => variant.id);
    for (const productVariantId of variantIds) {
      const existingProfile = await transaction.productRenderProfile.findFirst({
        where: { tenantId: input.tenantId, productVariantId, storefrontMediaAssetId: asset.id },
      });
      if (existingProfile) continue;
      const latest = await transaction.productRenderProfile.findFirst({
        where: { productVariantId }, orderBy: { version: "desc" }, select: { version: true },
      });
      await transaction.productRenderProfile.create({
        data: {
          tenantId: input.tenantId,
          productId: asset.productId,
          productVariantId,
          storefrontMediaAssetId: asset.id,
          version: (latest?.version ?? 0) + 1,
          status: ProductRenderProfileStatus.DRAFT,
          calibrationNotes: "Imported from Shopify. Calibrate engraving transform and safe-area mask before publishing.",
        },
      });
    }
    return asset.id;
  }));
}

export function markStorefrontMediaFailed(tenantId: string, assetId: string, errorCode: string) {
  return withPrisma((prisma) => prisma.storefrontMediaAsset.updateMany({
    where: { id: assetId, tenantId },
    data: { status: StorefrontMediaStatus.FAILED, errorCode },
  }));
}

export function listImportedProducts(tenantId: string) {
  return withPrismaRead((prisma) => prisma.storefrontProductLink.findMany({
    where: { tenantId, status: StorefrontLinkStatus.ACTIVE },
    orderBy: { lastSyncedAt: "desc" },
    select: {
      id: true,
      externalProductId: true,
      externalHandle: true,
      lastSyncedAt: true,
      product: {
        select: {
          id: true,
          name: true,
          status: true,
          mockups: { orderBy: { sortOrder: "asc" }, take: 1, select: { imageUrl: true } },
          variants: { select: { id: true, name: true, renderProfiles: { orderBy: { version: "desc" }, take: 1, select: { status: true } } } },
        },
      },
    },
  }));
}

function serializeEngravingArea(area: {
  id: string;
  name: string;
  widthMm: Prisma.Decimal;
  heightMm: Prisma.Decimal;
  marginTopMm: Prisma.Decimal;
  marginRightMm: Prisma.Decimal;
  marginBottomMm: Prisma.Decimal;
  marginLeftMm: Prisma.Decimal;
} | undefined) {
  if (!area) return null;
  return {
    id: area.id,
    name: area.name,
    widthMm: area.widthMm.toNumber(),
    heightMm: area.heightMm.toNumber(),
    marginTopMm: area.marginTopMm.toNumber(),
    marginRightMm: area.marginRightMm.toNumber(),
    marginBottomMm: area.marginBottomMm.toNumber(),
    marginLeftMm: area.marginLeftMm.toNumber(),
  };
}

function renderProfileReady(profile: {
  transform: Prisma.JsonValue | null;
  storefrontMediaAsset: {
    status: StorefrontMediaStatus;
    publicUrl: string | null;
    checksum: string | null;
  };
} | undefined) {
  return Boolean(
    profile
    && profile.storefrontMediaAsset.status === StorefrontMediaStatus.READY
    && profile.storefrontMediaAsset.publicUrl
    && profile.storefrontMediaAsset.checksum
    && catalogRenderTransformSchema.safeParse(profile.transform).success,
  );
}

export function getStorefrontCalibrationWorkspace(tenantId: string) {
  return withPrismaRead(async (prisma) => {
    const tenant = await prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: {
        id: true,
        materials: {
          where: { isActive: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true, code: true },
        },
        templates: {
          where: { status: ProductStatus.ACTIVE, deletedAt: null },
          orderBy: [{ name: "asc" }, { version: "desc" }],
          select: { id: true, name: true, slug: true, version: true, canvasDefinition: true },
        },
      },
    });
    if (!tenant) throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_NOT_FOUND");

    const links = await prisma.storefrontProductLink.findMany({
      where: { tenantId, status: StorefrontLinkStatus.ACTIVE },
      orderBy: { lastSyncedAt: "desc" },
      select: {
        id: true,
        connectionId: true,
        externalProductId: true,
        externalHandle: true,
        lastSyncedAt: true,
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            templateProducts: {
              where: { template: { status: ProductStatus.ACTIVE, deletedAt: null } },
              orderBy: { sortOrder: "asc" },
              select: { templateId: true },
            },
            storefrontMediaAssets: {
              where: { status: StorefrontMediaStatus.READY },
              orderBy: [{ version: "desc" }, { createdAt: "desc" }],
              select: {
                id: true,
                productVariantId: true,
                publicUrl: true,
                checksum: true,
                widthPx: true,
                heightPx: true,
                altText: true,
                version: true,
              },
            },
            variants: {
              where: { isActive: true },
              orderBy: { createdAt: "asc" },
              select: {
                id: true,
                name: true,
                sku: true,
                color: true,
                size: true,
                materialId: true,
                engravingAreas: {
                  orderBy: [{ position: "asc" }, { createdAt: "asc" }],
                  take: 1 + MAX_ADDITIONAL_ENGRAVING_AREAS,
                  select: {
                    id: true,
                    name: true,
                    position: true,
                    designTemplateId: true,
                    required: true,
                    widthMm: true,
                    heightMm: true,
                    marginTopMm: true,
                    marginRightMm: true,
                    marginBottomMm: true,
                    marginLeftMm: true,
                  },
                },
                renderProfiles: {
                  orderBy: { version: "desc" },
                  select: {
                    id: true,
                    storefrontMediaAssetId: true,
                    version: true,
                    status: true,
                    transform: true,
                    calibrationNotes: true,
                    approvedAt: true,
                    updatedAt: true,
                    storefrontMediaAsset: {
                      select: {
                        status: true,
                        publicUrl: true,
                        checksum: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    return {
      materials: tenant.materials,
      templates: tenant.templates.flatMap(({ canvasDefinition, ...template }) => {
        const definition = resolveTemplateDefinition(canvasDefinition);
        // textOnly templates are offered for additional areas, the rest for the primary area.
        return definition ? [{ ...template, textOnly: !templateEngravesLocation(definition) }] : [];
      }),
      products: links.map((link) => {
        const activeTemplateIds = link.product.templateProducts.map(({ templateId }) => templateId);
        const variants = link.product.variants.map((variant) => {
          const latestProfile = variant.renderProfiles[0];
          const approvedProfile = variant.renderProfiles.find(
            (profile) => profile.status === ProductRenderProfileStatus.APPROVED
              && renderProfileReady(profile),
          );
          const area = serializeEngravingArea(variant.engravingAreas.find((item) => item.position === 0));
          return {
            id: variant.id,
            name: variant.name,
            sku: variant.sku,
            color: variant.color,
            size: variant.size,
            materialId: variant.materialId,
            engravingArea: area,
            additionalAreas: variant.engravingAreas
              .filter((item) => item.position > 0 && item.designTemplateId)
              .map((item) => ({
                ...serializeEngravingArea(item)!,
                templateId: item.designTemplateId!,
                required: item.required,
              })),
            mediaAssets: link.product.storefrontMediaAssets
              .filter((asset) => !asset.productVariantId || asset.productVariantId === variant.id)
              .map((asset) => ({
                id: asset.id,
                imageUrl: asset.publicUrl!,
                checksum: asset.checksum!,
                widthPx: asset.widthPx,
                heightPx: asset.heightPx,
                altText: asset.altText,
                version: asset.version,
              })),
            profile: latestProfile ? {
              id: latestProfile.id,
              storefrontMediaAssetId: latestProfile.storefrontMediaAssetId,
              version: latestProfile.version,
              status: latestProfile.status,
              transform: catalogRenderTransformSchema.safeParse(latestProfile.transform).success
                ? catalogRenderTransformSchema.parse(latestProfile.transform)
                : null,
              calibrationNotes: latestProfile.calibrationNotes,
              approvedAt: latestProfile.approvedAt?.toISOString() ?? null,
              updatedAt: latestProfile.updatedAt.toISOString(),
            } : null,
            approved: Boolean(approvedProfile && area && variant.materialId),
          };
        });
        const readiness = evaluateProductPublicationReadiness({
          hasActiveStorefrontLink: true,
          activeTemplateCount: activeTemplateIds.length,
          variants: variants.map((variant) => ({
            id: variant.id,
            name: variant.name,
            materialAssigned: Boolean(variant.materialId),
            engravingAreaValid: storefrontEngravingAreaRecordSchema.safeParse(variant.engravingArea).success,
            approvedRenderProfile: variant.approved,
          })),
        });
        return {
          id: link.product.id,
          connectionId: link.connectionId,
          externalProductId: link.externalProductId,
          externalHandle: link.externalHandle,
          name: link.product.name,
          slug: link.product.slug,
          status: link.product.status,
          lastSyncedAt: link.lastSyncedAt.toISOString(),
          templateIds: activeTemplateIds,
          readiness,
          variants,
        };
      }),
    };
  });
}

export function saveStorefrontVariantCalibration(input: {
  tenantId: string;
  actorUserId: string;
  productVariantId: string;
  calibration: StorefrontCalibrationInput;
}) {
  return withPrisma(async (prisma) => {
    try {
      return await prisma.$transaction(async (transaction) => {
        const variant = await transaction.productVariant.findFirst({
          where: {
            id: input.productVariantId,
            product: {
              tenantId: input.tenantId,
              deletedAt: null,
              storefrontLinks: { some: { tenantId: input.tenantId, status: StorefrontLinkStatus.ACTIVE } },
            },
          },
          select: {
            id: true,
            productId: true,
            product: { select: { status: true } },
          },
        });
        if (!variant) throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_NOT_FOUND");

        const additionalTemplateIds = [...new Set(input.calibration.additionalAreas.map((area) => area.templateId))];
        const [material, templates, additionalTemplates, media, baseProfile] = await Promise.all([
          transaction.material.findFirst({
            where: { id: input.calibration.materialId, tenantId: input.tenantId, isActive: true },
            select: { id: true },
          }),
          transaction.designTemplate.findMany({
            where: {
              id: { in: input.calibration.templateIds },
              tenantId: input.tenantId,
              status: ProductStatus.ACTIVE,
              deletedAt: null,
            },
            select: { id: true, canvasDefinition: true },
          }),
          additionalTemplateIds.length
            ? transaction.designTemplate.findMany({
              where: {
                id: { in: additionalTemplateIds },
                tenantId: input.tenantId,
                status: ProductStatus.ACTIVE,
                deletedAt: null,
              },
              select: { id: true, canvasDefinition: true },
            })
            : Promise.resolve([]),
          transaction.storefrontMediaAsset.findFirst({
            where: {
              id: input.calibration.storefrontMediaAssetId,
              tenantId: input.tenantId,
              productId: variant.productId,
              status: StorefrontMediaStatus.READY,
              publicUrl: { not: null },
              checksum: { not: null },
              OR: [{ productVariantId: null }, { productVariantId: variant.id }],
            },
            select: { id: true },
          }),
          transaction.productRenderProfile.findFirst({
            where: {
              id: input.calibration.profileId,
              tenantId: input.tenantId,
              productId: variant.productId,
              productVariantId: variant.id,
            },
            select: { id: true, status: true, version: true, updatedAt: true },
          }),
        ]);

        if (!material) throw new StorefrontCalibrationRepositoryError("STOREFRONT_MATERIAL_NOT_FOUND");
        if (
          templates.length !== input.calibration.templateIds.length
          || additionalTemplates.length !== additionalTemplateIds.length
        ) {
          throw new StorefrontCalibrationRepositoryError("STOREFRONT_TEMPLATE_NOT_FOUND");
        }
        // The primary area engraves the location; additional areas engrave text only.
        const engravesLocation = (template: { canvasDefinition: Prisma.JsonValue }) => {
          const definition = resolveTemplateDefinition(template.canvasDefinition);
          return definition ? templateEngravesLocation(definition) : null;
        };
        if (
          templates.some((template) => engravesLocation(template) !== true)
          || additionalTemplates.some((template) => engravesLocation(template) !== false)
        ) {
          throw new StorefrontCalibrationRepositoryError("STOREFRONT_TEMPLATE_INCOMPATIBLE");
        }
        if (!media) throw new StorefrontCalibrationRepositoryError("STOREFRONT_MEDIA_NOT_READY");
        if (!baseProfile || baseProfile.updatedAt.toISOString() !== input.calibration.expectedUpdatedAt) {
          throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_CONFLICT");
        }

        const existingAreas = await transaction.engravingArea.findMany({
          where: { productId: variant.productId, productVariantId: variant.id },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: { id: true, position: true },
        });
        const existingArea = existingAreas.find((area) => area.position === 0);
        const areaData = {
          name: input.calibration.engravingArea.name,
          widthMm: input.calibration.engravingArea.widthMm,
          heightMm: input.calibration.engravingArea.heightMm,
          marginTopMm: input.calibration.engravingArea.marginTopMm,
          marginRightMm: input.calibration.engravingArea.marginRightMm,
          marginBottomMm: input.calibration.engravingArea.marginBottomMm,
          marginLeftMm: input.calibration.engravingArea.marginLeftMm,
          origin: "CENTER",
          shape: { schemaVersion: 1, type: "rect" },
        } satisfies Prisma.EngravingAreaUncheckedUpdateInput;
        if (existingArea) {
          await transaction.engravingArea.update({
            where: { id: existingArea.id },
            data: areaData,
          });
        } else {
          await transaction.engravingArea.create({
            data: {
              ...areaData,
              productId: variant.productId,
              productVariantId: variant.id,
            },
          });
        }
        // Additional areas keep their ids by position, so a re-save edits rather than
        // replaces them. Approved orders carry their own copy of each area.
        const extras = existingAreas.filter((area) => area.position > 0);
        for (const [index, extra] of input.calibration.additionalAreas.entries()) {
          const position = index + 1;
          const data = {
            name: extra.name,
            widthMm: extra.widthMm,
            heightMm: extra.heightMm,
            marginTopMm: extra.marginTopMm,
            marginRightMm: extra.marginRightMm,
            marginBottomMm: extra.marginBottomMm,
            marginLeftMm: extra.marginLeftMm,
            origin: "CENTER",
            shape: { schemaVersion: 1, type: "rect" },
            position,
            designTemplateId: extra.templateId,
            required: extra.required,
          } satisfies Prisma.EngravingAreaUncheckedUpdateInput;
          const current = extras.find((area) => area.position === position);
          if (current) {
            await transaction.engravingArea.update({ where: { id: current.id }, data });
          } else {
            await transaction.engravingArea.create({
              data: { ...data, productId: variant.productId, productVariantId: variant.id },
            });
          }
        }
        const stale = extras.filter((area) => area.position > input.calibration.additionalAreas.length);
        if (stale.length) {
          await transaction.engravingArea.deleteMany({ where: { id: { in: stale.map((area) => area.id) } } });
        }

        await transaction.productVariant.update({
          where: { id: variant.id },
          data: { materialId: material.id },
        });
        await transaction.templateProduct.deleteMany({
          where: { productId: variant.productId },
        });
        await transaction.templateProduct.createMany({
          data: input.calibration.templateIds.map((templateId, sortOrder) => ({
            productId: variant.productId,
            templateId,
            sortOrder,
          })),
        });

        let profile;
        if (baseProfile.status === ProductRenderProfileStatus.DRAFT) {
          const updated = await transaction.productRenderProfile.updateMany({
            where: {
              id: baseProfile.id,
              tenantId: input.tenantId,
              status: ProductRenderProfileStatus.DRAFT,
              updatedAt: baseProfile.updatedAt,
            },
            data: {
              storefrontMediaAssetId: media.id,
              transform: input.calibration.transform,
              calibrationNotes: input.calibration.calibrationNotes,
            },
          });
          if (updated.count !== 1) {
            throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_CONFLICT");
          }
          profile = await transaction.productRenderProfile.findUniqueOrThrow({
            where: { id: baseProfile.id },
          });
        } else {
          const latest = await transaction.productRenderProfile.findFirst({
            where: { productVariantId: variant.id },
            orderBy: { version: "desc" },
            select: { version: true },
          });
          profile = await transaction.productRenderProfile.create({
            data: {
              tenantId: input.tenantId,
              productId: variant.productId,
              productVariantId: variant.id,
              storefrontMediaAssetId: media.id,
              version: (latest?.version ?? 0) + 1,
              status: ProductRenderProfileStatus.DRAFT,
              transform: input.calibration.transform,
              calibrationNotes: input.calibration.calibrationNotes,
            },
          });
        }

        if (variant.product.status === ProductStatus.ACTIVE) {
          await transaction.product.update({
            where: { id: variant.productId },
            data: { status: ProductStatus.DRAFT },
          });
        }
        await transaction.auditLog.create({
          data: {
            tenantId: input.tenantId,
            actorUserId: input.actorUserId,
            action: "STOREFRONT_VARIANT_CALIBRATION_SAVED",
            entityType: "ProductRenderProfile",
            entityId: profile.id,
            metadata: {
              productId: variant.productId,
              productVariantId: variant.id,
              renderProfileVersion: profile.version,
              templateCount: templates.length,
              unpublishedForReview: variant.product.status === ProductStatus.ACTIVE,
            },
          },
        });
        return {
          id: profile.id,
          version: profile.version,
          status: profile.status,
          updatedAt: profile.updatedAt.toISOString(),
        };
      });
    } catch (error) {
      if (error instanceof StorefrontCalibrationRepositoryError) throw error;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_CONFLICT");
      }
      throw error;
    }
  });
}

export function approveStorefrontRenderProfile(input: {
  tenantId: string;
  actorUserId: string;
  productVariantId: string;
  profileId: string;
  expectedUpdatedAt: string;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const profile = await transaction.productRenderProfile.findFirst({
      where: {
        id: input.profileId,
        tenantId: input.tenantId,
        productVariantId: input.productVariantId,
        status: ProductRenderProfileStatus.DRAFT,
      },
      include: {
        productVariant: {
          include: {
            engravingAreas: { where: { position: 0 }, orderBy: { createdAt: "asc" }, take: 1 },
          },
        },
        product: {
          include: {
            templateProducts: {
              where: { template: { status: ProductStatus.ACTIVE, deletedAt: null } },
              select: { templateId: true },
            },
          },
        },
        storefrontMediaAsset: true,
      },
    });
    if (!profile) throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_NOT_FOUND");
    if (profile.updatedAt.toISOString() !== input.expectedUpdatedAt) {
      throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_CONFLICT");
    }
    const area = serializeEngravingArea(profile.productVariant.engravingAreas[0]);
    if (
      !profile.productVariant.materialId
      || !storefrontEngravingAreaRecordSchema.safeParse(area).success
      || profile.product.templateProducts.length === 0
      || profile.storefrontMediaAsset.status !== StorefrontMediaStatus.READY
      || !profile.storefrontMediaAsset.publicUrl
      || !profile.storefrontMediaAsset.checksum
      || !catalogRenderTransformSchema.safeParse(profile.transform).success
    ) {
      throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_INCOMPLETE");
    }

    await transaction.productRenderProfile.updateMany({
      where: {
        tenantId: input.tenantId,
        productVariantId: input.productVariantId,
        status: ProductRenderProfileStatus.APPROVED,
        id: { not: profile.id },
      },
      data: { status: ProductRenderProfileStatus.SUPERSEDED },
    });
    const approved = await transaction.productRenderProfile.updateMany({
      where: {
        id: profile.id,
        tenantId: input.tenantId,
        status: ProductRenderProfileStatus.DRAFT,
        updatedAt: profile.updatedAt,
      },
      data: {
        status: ProductRenderProfileStatus.APPROVED,
        approvedByUserId: input.actorUserId,
        approvedAt: new Date(),
      },
    });
    if (approved.count !== 1) {
      throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_CONFLICT");
    }
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "STOREFRONT_RENDER_PROFILE_APPROVED",
        entityType: "ProductRenderProfile",
        entityId: profile.id,
        metadata: {
          productId: profile.productId,
          productVariantId: profile.productVariantId,
          renderProfileVersion: profile.version,
          mediaAssetId: profile.storefrontMediaAssetId,
        },
      },
    });
    return {
      id: profile.id,
      version: profile.version,
      status: ProductRenderProfileStatus.APPROVED,
    };
  }));
}

async function loadProductPublicationReadiness(
  transaction: Prisma.TransactionClient,
  tenantId: string,
  productId: string,
) {
  const product = await transaction.product.findFirst({
    where: { id: productId, tenantId, deletedAt: null },
    include: {
      storefrontLinks: {
        where: { tenantId, status: StorefrontLinkStatus.ACTIVE },
        select: { id: true },
      },
      templateProducts: {
        where: { template: { status: ProductStatus.ACTIVE, deletedAt: null } },
        select: { templateId: true },
      },
      engravingAreas: { where: { productVariantId: null, position: 0 }, orderBy: { createdAt: "asc" }, take: 1 },
      variants: {
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
        include: {
          engravingAreas: { where: { position: 0 }, orderBy: { createdAt: "asc" }, take: 1 },
          renderProfiles: {
            where: { status: ProductRenderProfileStatus.APPROVED },
            orderBy: { version: "desc" },
            include: { storefrontMediaAsset: true },
          },
        },
      },
    },
  });
  if (!product) throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_NOT_FOUND");

  const readiness = evaluateProductPublicationReadiness({
    hasActiveStorefrontLink: product.storefrontLinks.length > 0,
    activeTemplateCount: product.templateProducts.length,
    variants: product.variants.map((variant) => {
      const area = serializeEngravingArea(variant.engravingAreas[0] ?? product.engravingAreas[0]);
      return {
        id: variant.id,
        name: variant.name,
        materialAssigned: Boolean(variant.materialId),
        engravingAreaValid: storefrontEngravingAreaRecordSchema.safeParse(area).success,
        approvedRenderProfile: variant.renderProfiles.some((profile) => renderProfileReady(profile)),
      };
    }),
  });
  return { product, readiness };
}

export function setStorefrontProductPublication(input: {
  tenantId: string;
  actorUserId: string;
  productId: string;
  action: "publish" | "unpublish";
  billingCeiling?: { connectionId: string; maxProducts: number };
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const { product, readiness } = await loadProductPublicationReadiness(
      transaction,
      input.tenantId,
      input.productId,
    );
    const status = input.action === "publish" ? ProductStatus.ACTIVE : ProductStatus.DRAFT;
    if (input.action === "publish" && !readiness.ready) {
      throw new StorefrontCalibrationRepositoryError(
        "STOREFRONT_PUBLICATION_NOT_READY",
        readiness,
      );
    }
    if (product.status !== status) {
      if (input.action === "publish" && input.billingCeiling) {
        const published = await transaction.storefrontProductLink.count({
          where: {
            tenantId: input.tenantId, connectionId: input.billingCeiling.connectionId, status: "ACTIVE",
            product: { tenantId: input.tenantId, status: ProductStatus.ACTIVE, deletedAt: null },
          },
        });
        if (published >= input.billingCeiling.maxProducts) {
          throw new StorefrontCalibrationRepositoryError("SHOPIFY_PLAN_LIMIT_REACHED");
        }
      }
      await transaction.product.update({
        where: { id: product.id },
        data: { status },
      });
      await transaction.auditLog.create({
        data: {
          tenantId: input.tenantId,
          actorUserId: input.actorUserId,
          action: input.action === "publish"
            ? "STOREFRONT_PRODUCT_PUBLISHED"
            : "STOREFRONT_PRODUCT_UNPUBLISHED",
          entityType: "Product",
          entityId: product.id,
          metadata: {
            activeVariantCount: product.variants.length,
            templateCount: product.templateProducts.length,
          },
        },
      });
    }
    return { productId: product.id, status, readiness };
  }, { isolationLevel: "Serializable" }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_CONFLICT");
    }
    throw error;
  }));
}

export function removeImportedShopifyProduct(input: {
  tenantId: string;
  actorUserId: string;
  productId: string;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const link = await transaction.storefrontProductLink.findFirst({
      where: {
        tenantId: input.tenantId,
        productId: input.productId,
        status: StorefrontLinkStatus.ACTIVE,
      },
      include: { product: { select: { id: true, status: true } } },
    });
    if (!link) throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_NOT_FOUND");
    await transaction.storefrontProductLink.update({
      where: { id: link.id },
      data: { status: StorefrontLinkStatus.ARCHIVED, lastSyncedAt: new Date() },
    });
    await transaction.product.update({
      where: { id: link.productId },
      data: { status: ProductStatus.ARCHIVED },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "STOREFRONT_PRODUCT_REMOVED",
        entityType: "Product",
        entityId: link.productId,
        metadata: {
          connectionId: link.connectionId,
          externalProductId: link.externalProductId,
          previousStatus: link.product.status,
        },
      },
    });
    return { productId: link.productId, status: ProductStatus.ARCHIVED };
  }));
}

export function getVariantStorefrontUploadContext(tenantId: string, productVariantId: string) {
  return withPrismaRead(async (prisma) => {
    const variant = await prisma.productVariant.findFirst({
      where: {
        id: productVariantId,
        product: {
          tenantId,
          deletedAt: null,
          storefrontLinks: { some: { tenantId, status: StorefrontLinkStatus.ACTIVE } },
        },
      },
      select: {
        id: true,
        productId: true,
        product: {
          select: {
            storefrontLinks: {
              where: { tenantId, status: StorefrontLinkStatus.ACTIVE },
              orderBy: { lastSyncedAt: "desc" },
              take: 1,
              select: { connectionId: true },
            },
          },
        },
      },
    });
    const connectionId = variant?.product.storefrontLinks[0]?.connectionId;
    if (!variant || !connectionId) {
      throw new StorefrontCalibrationRepositoryError("STOREFRONT_CALIBRATION_NOT_FOUND");
    }
    return { productId: variant.productId, productVariantId: variant.id, connectionId };
  });
}

export function createCustomStorefrontMediaAsset(input: {
  tenantId: string;
  actorUserId: string;
  productId: string;
  productVariantId: string;
  connectionId: string;
  externalMediaId: string;
  storagePath: string;
  publicUrl: string;
  checksum: string;
  contentType: string;
  widthPx: number | null;
  heightPx: number | null;
  altText: string | null;
  kind: "upload" | "studio_plate";
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const asset = await transaction.storefrontMediaAsset.create({
      data: {
        tenantId: input.tenantId,
        connectionId: input.connectionId,
        productId: input.productId,
        productVariantId: null,
        externalMediaId: input.externalMediaId,
        sourceUrl: input.publicUrl,
        storagePath: input.storagePath,
        publicUrl: input.publicUrl,
        checksum: input.checksum,
        contentType: input.contentType,
        widthPx: input.widthPx,
        heightPx: input.heightPx,
        altText: input.altText,
        version: 1,
        status: StorefrontMediaStatus.READY,
      },
    });
    await transaction.productMockup.create({
      data: {
        productId: input.productId,
        productVariantId: input.productVariantId,
        name: input.altText || (input.kind === "studio_plate" ? "Studio proof plate" : "Custom blank preview"),
        imageUrl: input.publicUrl,
        widthPx: input.widthPx,
        heightPx: input.heightPx,
        transform: { schemaVersion: 1, status: "custom-preview", mediaAssetId: asset.id } satisfies Prisma.InputJsonObject,
      },
    });
    const existingProfile = await transaction.productRenderProfile.findFirst({
      where: { tenantId: input.tenantId, productVariantId: input.productVariantId },
      orderBy: { version: "desc" },
      select: { id: true, version: true, status: true, updatedAt: true },
    });
    const profile = existingProfile ?? await transaction.productRenderProfile.create({
      data: {
        tenantId: input.tenantId,
        productId: input.productId,
        productVariantId: input.productVariantId,
        storefrontMediaAssetId: asset.id,
        version: 1,
        status: ProductRenderProfileStatus.DRAFT,
        calibrationNotes: input.kind === "studio_plate"
          ? "Generated Studio Proof Plate."
          : "Uploaded private blank preview photo.",
      },
      select: { id: true, version: true, status: true, updatedAt: true },
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: input.kind === "studio_plate" ? "STOREFRONT_STUDIO_PLATE_CREATED" : "STOREFRONT_CUSTOM_MEDIA_UPLOADED",
        entityType: "StorefrontMediaAsset",
        entityId: asset.id,
        metadata: {
          productId: input.productId,
          productVariantId: input.productVariantId,
          kind: input.kind,
          altText: input.altText,
        },
      },
    });
    return {
      asset: {
        id: asset.id,
        imageUrl: asset.publicUrl!,
        checksum: asset.checksum!,
        widthPx: asset.widthPx,
        heightPx: asset.heightPx,
        altText: asset.altText,
        version: asset.version,
      },
      profile: {
        id: profile.id,
        version: profile.version,
        status: profile.status,
        updatedAt: profile.updatedAt.toISOString(),
      },
    };
  }));
}

export function findLinkedShopifyProduct(tenantId: string, connectionId: string, externalProductId: string) {
  return withPrismaRead((prisma) => prisma.storefrontProductLink.findFirst({
    where: { tenantId, connectionId, externalProductId, status: StorefrontLinkStatus.ACTIVE },
    select: { id: true, productId: true },
  }));
}

export function archiveLinkedShopifyProduct(tenantId: string, connectionId: string, externalProductId: string) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const link = await transaction.storefrontProductLink.findFirst({
      where: { tenantId, connectionId, externalProductId },
      include: { product: { select: { status: true } } },
    });
    if (!link) return false;
    await transaction.storefrontProductLink.update({ where: { id: link.id }, data: { status: StorefrontLinkStatus.ARCHIVED, lastSyncedAt: new Date() } });
    if (link.product.status === ProductStatus.DRAFT) {
      await transaction.product.update({ where: { id: link.productId }, data: { status: ProductStatus.ARCHIVED } });
    }
    return true;
  }));
}

export function disconnectShopifyConnection(tenantId: string, connectionId: string) {
  return withPrisma((prisma) => prisma.storefrontConnection.updateMany({
    where: { id: connectionId, tenantId, provider: StorefrontProvider.SHOPIFY },
    data: {
      status: StorefrontConnectionStatus.DISCONNECTED,
      accessTokenCiphertext: "",
      refreshTokenCiphertext: null,
      tokenExpiresAt: null,
      refreshTokenExpiresAt: null,
      scopes: [],
      disconnectedAt: new Date(),
      version: { increment: 1 },
    },
  }));
}

export function recordShopifyWebhook(input: {
  tenantId: string;
  externalId: string;
  eventType: string;
  shopDomain: string;
  externalProductId?: string;
  externalOrderId?: string;
}) {
  return withPrisma(async (prisma) => {
    const existing = await prisma.webhookEvent.findUnique({
      where: { provider_externalId: { provider: "shopify", externalId: input.externalId } },
    });
    if (existing) return { webhook: existing, created: false };
    try {
      const webhook = await prisma.webhookEvent.create({
        data: {
          tenantId: input.tenantId,
          provider: "shopify",
          externalId: input.externalId,
          eventType: input.eventType,
          payload: {
            schemaVersion: 2,
            shopDomain: input.shopDomain,
            externalProductId: input.externalProductId ?? null,
            externalOrderId: input.externalOrderId ?? null,
          },
        },
      });
      return { webhook, created: true };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      const raced = await prisma.webhookEvent.findUniqueOrThrow({
        where: { provider_externalId: { provider: "shopify", externalId: input.externalId } },
      });
      return { webhook: raced, created: false };
    }
  });
}

export function finishShopifyWebhook(input: { tenantId: string; webhookId: string; connectionId: string; error?: string }) {
  return withPrisma(async (prisma) => prisma.$transaction([
    prisma.webhookEvent.updateMany({
      where: { id: input.webhookId, tenantId: input.tenantId, provider: "shopify" },
      data: input.error ? { failedAt: new Date(), error: input.error } : { processedAt: new Date(), failedAt: null, error: null },
    }),
    prisma.storefrontConnection.updateMany({
      where: { id: input.connectionId, tenantId: input.tenantId },
      data: { lastWebhookAt: new Date() },
    }),
  ]));
}
