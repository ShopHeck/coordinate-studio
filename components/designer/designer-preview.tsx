import { CheckCircle2 } from "lucide-react";

import { ProductMockup } from "@/components/product/product-mockup";
import type { CatalogVariant } from "@/lib/domain/catalog/types";

export function DesignerPreview({ productSlug = "bar-pendant", productName = "Bar pendant", variantName = "Matte black", preview }: {
  productSlug?: string;
  productName?: string;
  variantName?: string;
  preview?: CatalogVariant["preview"];
}) {
  return (
    <div className="designer-preview" aria-label="Coordinate design workspace preview">
      <div className="preview-topbar">
        <span>{productName} · {variantName}</span>
        <div className="preview-steps" aria-label="Step 2 of 4">
          <span /><span /><span /><span />
        </div>
      </div>
      <div className="preview-grid">
        <aside className="preview-controls" aria-hidden="true">
          <h3>Personalize</h3>
          <span className="control-label">Place</span>
          <div className="fake-input">Brooklyn Botanic Garden</div>
          <span className="control-label">Coordinates</span>
          <div className="fake-input">40.6694° N, 73.9624° W</div>
          <span className="control-label">Template</span>
          <div className="fake-input">Minimal Coordinates</div>
          <span className="control-label">Message</span>
          <div className="fake-input">Where our story began</div>
        </aside>
        <div className="preview-stage">
          <ProductMockup productSlug={productSlug} productName={productName} preview={preview} mode="hero" />
          <div className="preview-status"><CheckCircle2 aria-hidden="true" /> Inside safe area</div>
        </div>
      </div>
    </div>
  );
}
