import "server-only";

import { ProductStatus, TenantStatus } from "@prisma/client";

import { getServerEnv } from "@/lib/config/env";
import { withPrismaRead } from "@/lib/db/client";
import { previewCatalog } from "@/lib/domain/catalog/preview";
import { catalogRenderTransformSchema } from "@/lib/domain/catalog/render-profile";
import type { CatalogEngravingArea, PublicCatalog } from "@/lib/domain/catalog/types";
import { resolveTemplateDefinition } from "@/lib/domain/design/template-definition";

function serializeArea(area: {
  id: string;
  name: string;
  widthMm: { toNumber(): number };
  heightMm: { toNumber(): number };
  marginTopMm: { toNumber(): number };
  marginRightMm: { toNumber(): number };
  marginBottomMm: { toNumber(): number };
  marginLeftMm: { toNumber(): number };
}): CatalogEngravingArea {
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

export async function getPublicCatalog(): Promise<PublicCatalog> {
  const env = getServerEnv();
  if (!env.DATABASE_URL) {
    if (env.APP_ENV === "production") {
      throw new Error("DATABASE_NOT_CONFIGURED");
    }
    return previewCatalog;
  }

  const tenant = await withPrismaRead((prisma) => prisma.tenant.findFirst({
    where: {
      slug: env.PUBLIC_TENANT_SLUG,
      deletedAt: null,
      status: { in: [TenantStatus.TRIAL, TenantStatus.ACTIVE] },
    },
    select: {
      id: true,
      slug: true,
      name: true,
      templates: {
        where: { status: ProductStatus.ACTIVE, deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          slug: true,
          name: true,
          description: true,
          version: true,
          canvasDefinition: true,
          templateProducts: { select: { productId: true }, orderBy: { sortOrder: "asc" } },
        },
      },
      products: {
        where: { status: ProductStatus.ACTIVE, deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          slug: true,
          sku: true,
          name: true,
          description: true,
          basePriceCents: true,
          currency: true,
          estimatedSetupSec: true,
          estimatedEngravingSec: true,
          engravingAreas: { where: { position: 0 }, orderBy: { createdAt: "asc" } },
          storefrontLinks: { where: { status: "ACTIVE" }, take: 1, select: { id: true } },
          variants: {
            where: { isActive: true },
            orderBy: { createdAt: "asc" },
            include: {
              material: true,
              engravingAreas: { where: { position: 0 }, orderBy: { createdAt: "asc" } },
              renderProfiles: {
                where: { status: "APPROVED", storefrontMediaAsset: { status: "READY" } },
                orderBy: { version: "desc" },
                take: 1,
                include: { storefrontMediaAsset: true },
              },
            },
          },
        },
      },
    },
  }));

  if (!tenant) throw new Error("PUBLIC_TENANT_NOT_FOUND");

  return {
    tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
    templates: tenant.templates.flatMap((template) => {
      const definition = resolveTemplateDefinition(template.canvasDefinition);
      return definition ? [{
        id: template.id,
        slug: template.slug,
        name: template.name,
        description: template.description,
        version: template.version,
        definition,
        productIds: template.templateProducts.map(({ productId }) => productId),
      }] : [];
    }),
    source: "database",
    persistent: true,
    products: tenant.products.map((product) => ({
      id: product.id,
      slug: product.slug,
      sku: product.sku,
      name: product.name,
      description: product.description,
      basePriceCents: product.basePriceCents,
      currency: product.currency,
      estimatedProductionSec: product.estimatedSetupSec + product.estimatedEngravingSec,
      variants: product.variants.flatMap((variant) => {
        const area = variant.engravingAreas[0] ?? product.engravingAreas[0] ?? null;
        const renderProfile = variant.renderProfiles[0];
        const transform = renderProfile ? catalogRenderTransformSchema.safeParse(renderProfile.transform) : null;
        const imported = product.storefrontLinks.length > 0;
        if (imported && (!area || !renderProfile || !transform?.success || !renderProfile.storefrontMediaAsset.publicUrl || !renderProfile.storefrontMediaAsset.checksum)) return [];
        return [{
          id: variant.id,
          sku: variant.sku,
          name: variant.name,
          color: variant.color,
          size: variant.size,
          priceCents: variant.priceCents,
          material: variant.material
            ? { id: variant.material.id, name: variant.material.name, code: variant.material.code }
            : null,
          engravingArea: area ? serializeArea(area) : null,
          preview: renderProfile && transform?.success && renderProfile.storefrontMediaAsset.publicUrl && renderProfile.storefrontMediaAsset.checksum ? {
            mediaAssetId: renderProfile.storefrontMediaAsset.id,
            checksum: renderProfile.storefrontMediaAsset.checksum,
            imageUrl: renderProfile.storefrontMediaAsset.publicUrl,
            widthPx: renderProfile.storefrontMediaAsset.widthPx,
            heightPx: renderProfile.storefrontMediaAsset.heightPx,
            renderProfileId: renderProfile.id,
            renderProfileVersion: renderProfile.version,
            transform: transform.data,
          } : null,
        }];
      }),
    })).filter((product) => product.variants.length > 0),
  };
}

export async function getPublicProductBySlug(slug: string) {
  const catalog = await getPublicCatalog();
  return { catalog, product: catalog.products.find((product) => product.slug === slug) ?? null };
}
