import { AlertTriangle, ArrowUpRight } from "lucide-react";
import Link from "next/link";

import type { StorefrontOrderIssueDto } from "@/lib/db/shopify-order-repository";

const issueLabels: Record<StorefrontOrderIssueDto["code"], string> = {
  INVALID_DESIGN_REFERENCE: "Malformed design reference",
  UNKNOWN_DESIGN_REFERENCE: "Unknown design reference",
  WRONG_SHOP: "Design belongs to another store",
  DESIGN_BINDING_MISMATCH: "Product or variant mismatch",
  SNAPSHOT_INVALID: "Approved snapshot failed validation",
  PERSONALIZATION_FEE_MISSING: "Personalization fee not paid",
};

export function StorefrontOrderReviewQueue({ issues }: { issues: StorefrontOrderIssueDto[] }) {
  if (issues.length === 0) return null;
  return (
    <section className="operator-section" aria-labelledby="storefront-review-heading">
      <div className="operator-section-heading">
        <div>
          <p className="eyebrow">Manual review</p>
          <h2 id="storefront-review-heading">{issues.length} Shopify {issues.length === 1 ? "line needs" : "lines need"} attention</h2>
        </div>
        <p>No production output is created until the trusted store, product, variant, and approved snapshot agree. A missing personalization fee is flagged here but does not block production.</p>
      </div>
      <div className="production-list" role="list" aria-label="Shopify paid-order issues">
        {issues.map((issue) => (
          <Link className="production-row" href={`/dashboard/orders/${issue.order.id}`} key={issue.id} role="listitem">
            <span className="production-status-mark status-needs_review"><AlertTriangle aria-hidden="true" /></span>
            <span>
              <small>Shopify order</small>
              <strong>{issue.order.label ?? issue.order.number}</strong>
              <em>{issue.order.storeName ?? issue.order.shopDomain ?? "Connected store"}</em>
            </span>
            <span>
              <small>Issue</small>
              <strong>{issueLabels[issue.code]}</strong>
              <em>{issue.code === "PERSONALIZATION_FEE_MISSING" ? "Production continues; collect the fee" : "Production blocked"}</em>
            </span>
            <span>
              <small>Reference</small>
              <strong>{issue.designReference ? `${issue.designReference.slice(0, 18)}…` : "Missing"}</strong>
              <em>{issue.externalVariantId?.split("/").at(-1) ?? "Variant unavailable"}</em>
            </span>
            <ArrowUpRight aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}
