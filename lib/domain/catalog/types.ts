import type { TemplateDefinition } from "@/lib/domain/design/layout";

import type { CatalogRenderTransform } from "@/lib/domain/catalog/render-profile";

export type CatalogEngravingArea = {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
};

export type CatalogVariant = {
  id: string;
  sku: string;
  name: string;
  color: string | null;
  size: string | null;
  priceCents: number;
  material: { id: string; name: string; code: string } | null;
  engravingArea: CatalogEngravingArea | null;
  preview: {
    mediaAssetId: string;
    checksum: string;
    imageUrl: string;
    widthPx: number | null;
    heightPx: number | null;
    renderProfileId: string;
    renderProfileVersion: number;
    transform: CatalogRenderTransform;
  } | null;
};

export type CatalogProduct = {
  id: string;
  slug: string;
  sku: string;
  name: string;
  description: string | null;
  basePriceCents: number;
  currency: string;
  estimatedProductionSec: number;
  variants: CatalogVariant[];
};

export type CatalogDesignTemplate = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  version: number;
  definition: TemplateDefinition;
  productIds: string[];
};

export type PublicCatalog = {
  tenant: { id: string; slug: string; name: string };
  products: CatalogProduct[];
  templates: CatalogDesignTemplate[];
  source: "database" | "preview";
  persistent: boolean;
};

export function formatCatalogPrice(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}
