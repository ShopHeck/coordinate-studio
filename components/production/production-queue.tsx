import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, Cog, ShieldCheck } from "lucide-react";
import Link from "next/link";

import type { ProductionJobDto } from "@/lib/db/production-repository";

const statusLabels: Record<ProductionJobDto["status"], string> = {
  QUEUED: "Queued",
  NEEDS_REVIEW: "Needs review",
  READY: "Ready",
  ENGRAVING: "Engraving",
  QUALITY_CONTROL: "Quality control",
  PASSED: "QC passed",
  FAILED: "Failed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

function StatusIcon({ status }: { status: ProductionJobDto["status"] }) {
  if (status === "COMPLETED" || status === "PASSED") return <CheckCircle2 aria-hidden="true" />;
  if (status === "FAILED" || status === "NEEDS_REVIEW") return <AlertTriangle aria-hidden="true" />;
  if (status === "ENGRAVING") return <Cog aria-hidden="true" />;
  if (status === "QUALITY_CONTROL") return <ShieldCheck aria-hidden="true" />;
  return <Clock3 aria-hidden="true" />;
}

export function ProductionQueue({ jobs, emptyMessage = "No production jobs match this view." }: {
  jobs: ProductionJobDto[];
  emptyMessage?: string;
}) {
  if (jobs.length === 0) return <div className="operator-empty"><Clock3 aria-hidden="true" /><p>{emptyMessage}</p></div>;
  return (
    <div className="production-list" role="list" aria-label="Production jobs">
      {jobs.map((job) => (
        <Link className="production-row" href={`/dashboard/orders/${job.order.id}`} key={job.id} role="listitem">
          <span className={`production-status-mark status-${job.status.toLowerCase()}`}>
            <StatusIcon status={job.status} />
          </span>
          <span>
            <small>Order</small>
            <strong>{job.order.number}</strong>
            <em>{job.order.source === "SHOPIFY" ? job.order.externalOrderLabel ?? "Shopify order" : job.order.customerName ?? "Customer"}</em>
          </span>
          <span>
            <small>Product</small>
            <strong>{job.item.productName}</strong>
            <em>{job.item.quantity} × {job.item.variantName}</em>
          </span>
          <span>
            <small>Status</small>
            <strong>{statusLabels[job.status]}</strong>
            <em>v{job.version} · {Math.ceil(job.estimatedDurationSec / 60)} min est.</em>
          </span>
          <ArrowUpRight aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}
