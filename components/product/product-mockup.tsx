import type { ReactNode } from "react";

import type { CatalogVariant } from "@/lib/domain/catalog/types";

type ProductMockupProps = {
  children?: ReactNode;
  className?: string;
  mode?: "card" | "selection" | "hero" | "production" | "cart";
  productSlug: string;
  productName?: string;
  preview?: CatalogVariant["preview"];
  showDefaultEngraving?: boolean;
};

function BarPendantChain() {
  return (
    <svg className="bar-pendant-chain" viewBox="0 0 800 300" preserveAspectRatio="none" aria-hidden="true">
      <path className="chain-shadow" d="M-18 8C62 28 96 117 114 255" />
      <path className="chain-shadow" d="M818 8C738 28 704 117 686 255" />
      <path className="chain-highlight" d="M-18 5C62 25 96 114 114 252" />
      <path className="chain-highlight" d="M818 5C738 25 704 114 686 252" />
    </svg>
  );
}

function DefaultEngraving() {
  return (
    <div className="bar-pendant-default-engraving">
      <span>40.6694° N · 73.9624° W</span>
      <small>Brooklyn · New York</small>
    </div>
  );
}

/**
 * The canonical customer-facing product renderer. Its face keeps the same 38:8
 * physical proportion as the seeded Bar Pendant engraving area in every mode.
 */
export function ProductMockup({
  children,
  className = "",
  mode = "card",
  productSlug,
  productName,
  preview,
  showDefaultEngraving = true,
}: ProductMockupProps) {
  if (preview) {
    const { overlay } = preview.transform;
    const ratio = preview.widthPx && preview.heightPx ? `${preview.widthPx} / ${preview.heightPx}` : "4 / 3";
    return (
      <div
        className={`product-mockup product-mockup-${mode} product-mockup-imported ${className}`.trim()}
        data-media-asset-id={preview.mediaAssetId}
        data-render-profile={`${preview.renderProfileId}:${preview.renderProfileVersion}`}
        data-product-slug={productSlug}
      >
        <div className="imported-product-frame" style={{ aspectRatio: ratio }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={`imported-product-source is-${preview.transform.imageFit}`} src={preview.imageUrl} alt={productName ?? "Imported product"} />
          <div
            className="imported-product-engraving"
            style={{
              left: `${overlay.leftPercent}%`,
              top: `${overlay.topPercent}%`,
              width: `${overlay.widthPercent}%`,
              height: `${overlay.heightPercent}%`,
              transform: `rotate(${overlay.rotateDeg}deg)`,
            }}
          >
            {children ?? (showDefaultEngraving ? <DefaultEngraving /> : null)}
          </div>
        </div>
      </div>
    );
  }
  const model = productSlug === "bar-pendant" ? "bar-pendant" : "catalog-object";

  return (
    <div
      className={`product-mockup product-mockup-${mode} ${className}`.trim()}
      data-product-model={model}
      data-product-slug={productSlug}
    >
      <BarPendantChain />
      <div className="bar-pendant-assembly">
        <span className="bar-pendant-terminal bar-pendant-terminal-left" aria-hidden="true" />
        <div className="bar-pendant-body">
          <div className="bar-pendant-face">
            {children ?? (showDefaultEngraving ? <DefaultEngraving /> : null)}
          </div>
        </div>
        <span className="bar-pendant-terminal bar-pendant-terminal-right" aria-hidden="true" />
      </div>
      <span className="bar-pendant-ground-shadow" aria-hidden="true" />
    </div>
  );
}
