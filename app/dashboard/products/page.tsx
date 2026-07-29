import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { OperatorShell } from "@/components/production/operator-shell";
import { StaffAccessPanel } from "@/components/production/staff-access-panel";
import { ShopifyCalibrationStudio } from "@/components/storefront/shopify-calibration-studio";
import { ShopifyCatalogManager } from "@/components/storefront/shopify-catalog-manager";
import { resolveStaffPage } from "@/lib/application/staff-page";
import { integrationReadiness } from "@/lib/config/env";
import {
  getStorefrontCalibrationWorkspace,
  listImportedProducts,
  listShopifyConnections,
} from "@/lib/db/storefront-repository";

export const dynamic = "force-dynamic";

export default async function DashboardProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ shopify?: string; shop?: string }>;
}) {
  const query = await searchParams;
  const suggestedShopDomain = typeof query.shop === "string" && /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(query.shop)
    ? query.shop
    : undefined;
  const next = new URLSearchParams();
  if (suggestedShopDomain) next.set("shop", suggestedShopDomain);
  if (query.shopify === "install") next.set("shopify", "install");
  const nextPath = `/dashboard/products${next.size ? `?${next}` : ""}`;
  const access = await resolveStaffPage("catalog:manage");
  if (!access.granted) {
    return (
      <ScaffoldPage badge="Protected catalog" eyebrow="Products" title="The connected catalog is protected." description="Only business owners and administrators can connect a storefront or import products.">
        <StaffAccessPanel code={access.code} next={nextPath} />
      </ScaffoldPage>
    );
  }
  const [connections, imported, calibrationWorkspace] = await Promise.all([
    listShopifyConnections(access.actor.tenantId),
    listImportedProducts(access.actor.tenantId),
    getStorefrontCalibrationWorkspace(access.actor.tenantId),
  ]);
  return (
    <OperatorShell
      actor={access.actor}
      eyebrow="Connected catalog"
      title="Bring Shopify products into the studio without redrawing them."
      description="Select only the products you engrave. Coordinate Studio mirrors their source photography, creates tenant-owned draft records, and holds them from sale until each engraving render is calibrated and approved."
    >
      <ShopifyCatalogManager
        configured={integrationReadiness().shopify}
        oauthResult={query.shopify === "connected" || query.shopify === "cancelled" || query.shopify === "failed" || query.shopify === "install" ? query.shopify : undefined}
        suggestedShopDomain={suggestedShopDomain}
        connections={connections.map((connection) => ({
          id: connection.id,
          shopDomain: connection.shopDomain,
          displayName: connection.displayName,
          status: connection.status,
          apiVersion: connection.apiVersion,
          lastSyncAt: connection.lastSyncAt?.toISOString() ?? null,
          importedCount: connection._count.productLinks,
        }))}
        imported={imported.map((link) => ({
          id: link.id,
          externalProductId: link.externalProductId,
          lastSyncedAt: link.lastSyncedAt.toISOString(),
          product: {
            id: link.product.id,
            name: link.product.name,
            status: link.product.status,
            imageUrl: link.product.mockups[0]?.imageUrl ?? null,
            variants: link.product.variants.map((variant) => ({
              id: variant.id,
              name: variant.name,
              renderStatus: variant.renderProfiles[0]?.status ?? "MISSING",
            })),
          },
        }))}
      />
      <ShopifyCalibrationStudio initialWorkspace={calibrationWorkspace} />
    </OperatorShell>
  );
}
