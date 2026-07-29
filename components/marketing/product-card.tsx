import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { ProductMockup } from "@/components/product/product-mockup";
import type { CatalogVariant } from "@/lib/domain/catalog/types";

type ProductCardProps = {
  slug: string;
  name: string;
  category: string;
  price: string;
  preview?: CatalogVariant["preview"];
};

export function ProductCard({ slug, name, category, price, preview }: ProductCardProps) {
  return (
    <Link className="product-card" href={`/products/${slug}`}>
      <div className="product-swatch" aria-hidden="true">
        <ProductMockup productSlug={slug} productName={name} preview={preview} mode="card" />
      </div>
      <div className="product-card-copy">
        <span>{category}</span>
        <h2>{name}</h2>
        <p>From {price}</p>
      </div>
      <ArrowUpRight aria-hidden="true" />
    </Link>
  );
}
