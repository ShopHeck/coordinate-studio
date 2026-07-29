import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { DesignerPreview } from "@/components/designer/designer-preview";
import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { Button } from "@/components/ui/button";
import { getPublicProductBySlug } from "@/lib/db/catalog-repository";
import { formatCatalogPrice } from "@/lib/domain/catalog/types";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { product } = await getPublicProductBySlug(slug);
  if (!product) {
    return <ScaffoldPage eyebrow="Product unavailable" title="This piece is not in the active catalog." description="Return to the catalog to choose an available engraving canvas." />;
  }
  const variant = product.variants[0];
  return (
    <ScaffoldPage
      eyebrow={variant?.material?.name ?? "Personalized piece"}
      title="A slim canvas for the place that stays with you."
      description={product.description ?? "Made to preserve a meaningful location."}
    >
      <div className="detail-layout">
        <DesignerPreview productSlug={product.slug} productName={product.name} variantName={variant?.name} preview={variant?.preview} />
        <aside className="detail-panel">
          <p className="eyebrow">From {formatCatalogPrice(variant?.priceCents ?? product.basePriceCents, product.currency)}</p>
          <h2>{product.name}</h2>
          <ul>
            <li>{variant?.material?.name ?? "Configured material"}</li>
            <li>{variant?.engravingArea ? `${variant.engravingArea.widthMm} × ${variant.engravingArea.heightMm} mm engraving area` : "Engraving area configured by the studio"}</li>
            <li>{Math.ceil(product.estimatedProductionSec / 60)} minute production estimate</li>
          </ul>
          <Button asChild size="lg">
            <Link href="/design/new">Personalize this piece <ArrowRight aria-hidden="true" /></Link>
          </Button>
        </aside>
      </div>
    </ScaffoldPage>
  );
}
