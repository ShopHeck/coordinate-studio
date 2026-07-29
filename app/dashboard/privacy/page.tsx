import { AlertTriangle, CheckCircle2, Clock3, ShieldCheck } from "lucide-react";

import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { OperatorShell } from "@/components/production/operator-shell";
import { StaffAccessPanel } from "@/components/production/staff-access-panel";
import { resolveStaffPage } from "@/lib/application/staff-page";
import { listPrivacyRequests } from "@/lib/db/privacy-repository";

export const dynamic = "force-dynamic";

export default async function PrivacyOperationsPage() {
  const access = await resolveStaffPage("privacy:manage");
  if (!access.granted) {
    return (
      <ScaffoldPage
        badge="Restricted compliance operations"
        eyebrow="Privacy"
        title="Privacy requests are owner-controlled."
        description="Only a business owner or administrator can review request evidence, legal holds, and completion state."
      >
        <StaffAccessPanel code={access.code} next="/dashboard/privacy" />
      </ScaffoldPage>
    );
  }

  const requests = await listPrivacyRequests(access.actor.tenantId);
  const open = requests.filter(({ status }) => status === "REVIEW_REQUIRED" || status === "RECEIVED");
  const holds = requests.filter(({ status }) => status === "LEGAL_HOLD");
  const overdue = requests.filter(({ overdue }) => overdue);
  const complete = requests.filter(({ status }) => status === "COMPLETED");

  return (
    <OperatorShell
      actor={access.actor}
      eyebrow="Privacy operations"
      title="Every request has a deadline and evidence trail."
      description="The queue contains no raw Shopify webhook body or customer contact fields. Completion and legal-hold actions require explicit confirmation, a current version, and an owner-level role."
    >
      <div className="metric-grid operator-metrics">
        <article><Clock3 aria-hidden="true" /><span>Needs review</span><strong>{open.length}</strong></article>
        <article><AlertTriangle aria-hidden="true" /><span>Overdue</span><strong>{overdue.length}</strong></article>
        <article><ShieldCheck aria-hidden="true" /><span>Legal hold</span><strong>{holds.length}</strong></article>
        <article><CheckCircle2 aria-hidden="true" /><span>Completed</span><strong>{complete.length}</strong></article>
      </div>
      <section className="operator-section">
        <div className="operator-section-heading">
          <div>
            <p className="eyebrow">Verified Shopify events</p>
            <h2>{requests.length} privacy {requests.length === 1 ? "request" : "requests"}</h2>
          </div>
          <p>Earliest due date appears first.</p>
        </div>
        {requests.length ? (
          <div className="privacy-request-list">
            {requests.map((request) => (
              <article key={request.id} data-overdue={request.overdue || undefined}>
                <header>
                  <div>
                    <span>{request.topic.replaceAll("_", " ").toLowerCase()}</span>
                    <strong>{request.status.replaceAll("_", " ").toLowerCase()}</strong>
                  </div>
                  <small>Due {new Date(request.dueAt).toLocaleDateString("en-US")}</small>
                </header>
                <dl>
                  <div><dt>Matched orders</dt><dd>{request.matchedOrderCount}</dd></div>
                  <div><dt>Redacted rows</dt><dd>{request.redactedRecordCount}</dd></div>
                  <div><dt>Version</dt><dd>{request.version}</dd></div>
                  <div><dt>Disposition</dt><dd>{request.disposition?.replaceAll("_", " ").toLowerCase() ?? "received"}</dd></div>
                </dl>
                {request.jobs.length ? (
                  <p>
                    Automation: {request.jobs.map((job) => (
                      `${job.type.replaceAll("_", " ").toLowerCase()} · ${job.status.replaceAll("_", " ").toLowerCase()}`
                    )).join(" | ")}
                  </p>
                ) : null}
                {request.artifact?.status === "READY" ? (
                  <a
                    className="button button-secondary"
                    href={`/api/v1/privacy/requests/${request.id}/export`}
                  >
                    Download private export
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="operator-empty">
            <ShieldCheck aria-hidden="true" />
            <h3>No privacy requests have been received.</h3>
            <p>Verified Shopify compliance events will appear here without their raw customer payload.</p>
          </div>
        )}
      </section>
    </OperatorShell>
  );
}
