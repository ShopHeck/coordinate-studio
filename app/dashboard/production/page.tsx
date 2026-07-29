import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { OperatorShell } from "@/components/production/operator-shell";
import { ProductionQueue } from "@/components/production/production-queue";
import { StaffAccessPanel } from "@/components/production/staff-access-panel";
import { StorefrontOrderReviewQueue } from "@/components/production/storefront-order-review-queue";
import { resolveStaffPage } from "@/lib/application/staff-page";
import { listProductionJobs } from "@/lib/db/production-repository";
import { listOpenStorefrontOrderIssues } from "@/lib/db/shopify-order-repository";

export const dynamic = "force-dynamic";

export default async function ProductionPage() {
  const access = await resolveStaffPage("production:read");
  if (!access.granted) {
    return (
      <ScaffoldPage badge="Protected operations" eyebrow="Production" title="The production queue is protected." description="Only active tenant staff with production visibility can review these jobs.">
        <StaffAccessPanel code={access.code} next="/dashboard/production" />
      </ScaffoldPage>
    );
  }
  const [jobs, storefrontIssues] = await Promise.all([
    listProductionJobs(access.actor.tenantId),
    listOpenStorefrontOrderIssues(access.actor.tenantId),
  ]);
  return (
    <OperatorShell
      actor={access.actor}
      eyebrow="Production queue"
      title="Move work through a controlled state machine."
      description="Jobs are created only from paid order items. Operator actions use explicit transitions, current versions, immutable snapshots, and audit records."
    >
      <StorefrontOrderReviewQueue issues={storefrontIssues} />
      <section className="operator-section">
        <div className="operator-section-heading">
          <div><p className="eyebrow">All active work</p><h2>{jobs.length} production {jobs.length === 1 ? "job" : "jobs"}</h2></div>
          <p>Oldest work appears first within each status.</p>
        </div>
        <ProductionQueue jobs={jobs} />
      </section>
    </OperatorShell>
  );
}
