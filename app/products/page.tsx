import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { ProductCard } from "@/components/marketing/product-card";
import { Badge } from "@/components/ui/badge";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { formatCatalogPrice } from "@/lib/domain/catalog/types";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const catalog = await getPublicCatalog();
  return (
    <ScaffoldPage
      eyebrow="Choose the canvas"
      title="A meaningful object starts with the right form."
      description="Every option comes from the tenant catalog with its real variant, price, material, production estimate, and millimeter-accurate engraving area."
    >
      {catalog.source === "preview" && <Badge className="source-badge">Preview catalog · database not connected</Badge>}
      <div className="product-grid">
        {catalog.products.map((product) => (
          <ProductCard
            key={product.id}
            slug={product.slug}
            name={product.name}
            category={product.variants[0]?.material?.name ?? "Personalized piece"}
            price={formatCatalogPrice(product.variants[0]?.priceCents ?? product.basePriceCents, product.currency)}
            preview={product.variants[0]?.preview}
          />
        ))}
      </div>
    </ScaffoldPage>
  );
}
