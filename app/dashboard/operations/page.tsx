import { Activity, AlertTriangle, CheckCircle2, Clock3, RadioTower } from "lucide-react";

import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { OperatorShell } from "@/components/production/operator-shell";
import { StaffAccessPanel } from "@/components/production/staff-access-panel";
import { resolveStaffPage } from "@/lib/application/staff-page";
import { getLaunchOperationsSummary } from "@/lib/db/operations-repository";

export const dynamic = "force-dynamic";

export default async function LaunchOperationsPage() {
  const access = await resolveStaffPage("operations:read");
  if (!access.granted) {
    return (
      <ScaffoldPage
        badge="Restricted launch operations"
        eyebrow="Operations"
        title="Launch signals are owner-controlled."
        description="Only a business owner or administrator can review webhook failures, dead letters, billing delivery, and overdue privacy work."
      >
        <StaffAccessPanel code={access.code} next="/dashboard/operations" />
      </ScaffoldPage>
    );
  }
  const summary = await getLaunchOperationsSummary(access.actor.tenantId);
  const { metrics } = summary;
  const blocking = metrics.failedWebhooks + metrics.stalledWebhooks
    + metrics.durableDeadLetters + metrics.usageDeadLetters
    + metrics.subscriptionSyncErrors + metrics.overduePrivacy;
  const retrying = metrics.durableRetries + metrics.usageRetries + metrics.staleUsage;
  const review = metrics.openOrderIssues + metrics.failedProductionJobs;

  return (
    <OperatorShell
      actor={access.actor}
      eyebrow="Launch operations"
      title="Submission signals, without customer data."
      description="This tenant-scoped console surfaces provider failures, queue health, billing delivery, privacy deadlines, and production review work using stable codes only."
    >
      <div className="operations-status" data-status={summary.status} role="status">
        {summary.status === "healthy" ? <CheckCircle2 aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
        <div>
          <strong>{summary.status === "healthy" ? "No launch blockers detected" : summary.status === "blocked" ? "Launch blockers need attention" : "Operational review recommended"}</strong>
          <span>Snapshot generated {new Date(summary.generatedAt).toLocaleString("en-US")}</span>
        </div>
      </div>
      <div className="metric-grid operator-metrics">
        <article><AlertTriangle aria-hidden="true" /><span>Blocking signals</span><strong>{blocking}</strong></article>
        <article><Clock3 aria-hidden="true" /><span>Retrying or stale</span><strong>{retrying}</strong></article>
        <article><Activity aria-hidden="true" /><span>Manual review</span><strong>{review}</strong></article>
        <article><RadioTower aria-hidden="true" /><span>Billing sync errors</span><strong>{metrics.subscriptionSyncErrors}</strong></article>
      </div>
      <section className="operator-section">
        <div className="operator-section-heading">
          <div><p className="eyebrow">Safe operational evidence</p><h2>Recent retry and failure signals</h2></div>
          <p>No raw webhook bodies, tokens, buyer details, addresses, or coordinates appear here.</p>
        </div>
        {summary.alerts.length ? (
          <div className="operations-alert-list" role="list">
            {summary.alerts.map((alert) => (
              <article key={`${alert.category}:${alert.id}`} role="listitem">
                <span>{alert.category}</span>
                <strong>{alert.label}</strong>
                <code>{alert.errorCode}</code>
                <small>{alert.status.replaceAll("_", " ").toLowerCase()} · {new Date(alert.occurredAt).toLocaleString("en-US")}</small>
              </article>
            ))}
          </div>
        ) : (
          <div className="operator-empty"><CheckCircle2 aria-hidden="true" /><p>No recent failure or retry signals.</p></div>
        )}
      </section>
    </OperatorShell>
  );
}
