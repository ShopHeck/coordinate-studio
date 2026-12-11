import { CheckCircle2, Clock3, FileCheck2, MapPin, PackageCheck, ShieldCheck, UserRound } from "lucide-react";
import { notFound } from "next/navigation";

import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { OperatorShell } from "@/components/production/operator-shell";
import { ProductionJobActions } from "@/components/production/production-job-actions";
import { StaffAccessPanel } from "@/components/production/staff-access-panel";
import { resolveStaffPage } from "@/lib/application/staff-page";
import {
  getProductionOrder,
  listActiveMachineProfiles,
  listProductionAudit,
} from "@/lib/db/production-repository";
import { roleCan } from "@/lib/security/tenant-access";

export const dynamic = "force-dynamic";

function date(value: string | Date | null) {
  return value ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Not recorded";
}

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

export default async function DashboardOrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const access = await resolveStaffPage("order:read");
  if (!access.granted) {
    return (
      <ScaffoldPage badge="Protected operations" eyebrow="Order detail" title="Order production details are protected." description="The server validates staff identity, tenant membership, and capability before reading an immutable customer snapshot.">
        <StaffAccessPanel code={access.code} next={`/dashboard/orders/${orderId}`} />
      </ScaffoldPage>
    );
  }
  const [order, machines] = await Promise.all([
    getProductionOrder(access.actor.tenantId, orderId),
    listActiveMachineProfiles(access.actor.tenantId),
  ]);
  if (!order) notFound();
  const entityIds = [order.id, ...order.jobs.flatMap((job) => [job.id, ...job.files.map((file) => file.id)])];
  const audit = await listProductionAudit(access.actor.tenantId, entityIds);
  const canManage = roleCan(access.actor.role, "production:manage");
  const canExport = roleCan(access.actor.role, "export:generate");

  return (
    <OperatorShell
      actor={access.actor}
      eyebrow={`Order ${order.externalOrderLabel ?? order.number}`}
      title="One source of truth from payment to quality control."
      description="Each job below references the customer-approved order snapshot. Live canvas state cannot alter production output."
    >
      <section className="order-facts" aria-label="Order summary">
        <div><UserRound aria-hidden="true" /><span><small>{order.source === "SHOPIFY" ? "Commerce source" : "Customer"}</small><strong>{order.source === "SHOPIFY" ? order.storefront?.displayName ?? "Shopify" : order.customerName ?? "Customer"}</strong><em>{order.source === "SHOPIFY" ? "Buyer contact remains in Shopify" : order.customerEmail}</em></span></div>
        <div><PackageCheck aria-hidden="true" /><span><small>Status</small><strong>{order.status.replaceAll("_", " ")}</strong><em>{order.fulfillmentMethod.toLowerCase()}</em></span></div>
        <div><CheckCircle2 aria-hidden="true" /><span><small>Payment</small><strong>{order.paymentStatus}</strong><em>{money(order.totalCents, order.currency)}</em></span></div>
        <div><Clock3 aria-hidden="true" /><span><small>Placed</small><strong>{date(order.placedAt)}</strong><em>{order.jobs.length} production {order.jobs.length === 1 ? "job" : "jobs"}</em></span></div>
      </section>

      <div className="order-production-stack">
        {order.jobs.map((job, index) => {
          const snapshot = job.item.snapshot;
          return (
            <article className="production-job-detail" key={job.id}>
              <header>
                <div><p className="eyebrow">Production job {index + 1}</p><h2>{job.item.productName}</h2><span>{job.item.quantity} × {job.item.variantName} · {job.item.materialName ?? "Material not specified"}</span></div>
                <div className="job-version-status"><strong>{job.status.replaceAll("_", " ")}</strong><span>Version {job.version}</span></div>
              </header>
              {snapshot ? (
                <div className="production-review-grid">
                  <section>
                    <MapPin aria-hidden="true" />
                    <h3>Approved location</h3>
                    <p>{snapshot.placeLabel ?? "Selected coordinates"}</p>
                    <code>{snapshot.formattedCoordinates}</code>
                  </section>
                  <section>
                    <FileCheck2 aria-hidden="true" />
                    <h3>Approved design</h3>
                    <p>{snapshot.templateName.replaceAll("-", " ")}</p>
                    <code>{snapshot.personalization.primaryText || snapshot.personalization.message || "Coordinates only"}</code>
                  </section>
                  <section>
                    <ShieldCheck aria-hidden="true" />
                    <h3>Production geometry</h3>
                    <p>{snapshot.engravingArea.widthMm} × {snapshot.engravingArea.heightMm} mm</p>
                    <code>{snapshot.document.elements.length} allowlisted elements · safe</code>
                  </section>
                  {snapshot.additionalAreas.map((extra) => (
                    <section key={extra.name}>
                      <FileCheck2 aria-hidden="true" />
                      <h3>{extra.name}</h3>
                      <p>{extra.widthMm} × {extra.heightMm} mm · same production file</p>
                      <code>{extra.text}</code>
                    </section>
                  ))}
                </div>
              ) : <p className="job-action-error">The immutable design snapshot failed validation. Production is blocked.</p>}
              <ProductionJobActions
                job={{ id: job.id, status: job.status, version: job.version, internalNotes: job.internalNotes, files: job.files }}
                machines={machines.map(({ id, name, manufacturer, model }) => ({ id, name, manufacturer, model }))}
                canManage={canManage && Boolean(snapshot)}
                canExport={canExport && Boolean(snapshot)}
              />
            </article>
          );
        })}
      </div>

      <section className="audit-card">
        <div><p className="eyebrow">Audit history</p><h2>Privileged production events</h2></div>
        {audit.length === 0 ? <p>No production audit events yet.</p> : (
          <ol>
            {audit.map((entry) => (
              <li key={entry.id}>
                <span aria-hidden="true" />
                <div><strong>{entry.action.replaceAll("_", " ")}</strong><small>{entry.actor?.displayName ?? entry.actor?.email ?? "System"} · {date(entry.createdAt)}</small></div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </OperatorShell>
  );
}
