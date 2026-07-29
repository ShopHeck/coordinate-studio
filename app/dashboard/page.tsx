import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, Cog } from "lucide-react";
import Link from "next/link";

import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { OperatorShell } from "@/components/production/operator-shell";
import { ProductionQueue } from "@/components/production/production-queue";
import { StaffAccessPanel } from "@/components/production/staff-access-panel";
import { resolveStaffPage } from "@/lib/application/staff-page";
import { getProductionMetrics, listProductionJobs } from "@/lib/db/production-repository";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const access = await resolveStaffPage("dashboard:read");
  if (!access.granted) {
    return (
      <ScaffoldPage
        badge="Protected operations"
        eyebrow="Operator workspace"
        title="Production authority begins with identity."
        description="The live workspace requires a validated Supabase user and an active tenant staff membership."
      >
        <StaffAccessPanel code={access.code} />
      </ScaffoldPage>
    );
  }
  const [metrics, jobs] = await Promise.all([
    getProductionMetrics(access.actor.tenantId),
    listProductionJobs(access.actor.tenantId, { limit: 5 }),
  ]);
  return (
    <OperatorShell
      actor={access.actor}
      eyebrow="Operator workspace"
      title="Today’s production, clearly staged."
      description="Every count comes from the active tenant. Every mutation repeats authorization and requires the current job version."
    >
      <div className="metric-grid operator-metrics">
        <article><Clock3 aria-hidden="true" /><span>Queued or review</span><strong>{metrics.queued}</strong></article>
        <article><CheckCircle2 aria-hidden="true" /><span>Ready</span><strong>{metrics.ready}</strong></article>
        <article><Cog aria-hidden="true" /><span>Active</span><strong>{metrics.active}</strong></article>
        <article><AlertTriangle aria-hidden="true" /><span>Failed</span><strong>{metrics.failed}</strong></article>
      </div>
      <section className="queue-card">
        <div className="queue-heading">
          <div><p className="eyebrow">Live queue</p><h2>Priority jobs</h2></div>
          <Link href="/dashboard/production">View all <ArrowUpRight aria-hidden="true" /></Link>
        </div>
        <ProductionQueue jobs={jobs} emptyMessage="Paid order items will appear here after verified fulfillment." />
      </section>
    </OperatorShell>
  );
}
