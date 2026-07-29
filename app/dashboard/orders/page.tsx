import { ArrowUpRight, PackageCheck } from "lucide-react";
import Link from "next/link";

import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { OperatorShell } from "@/components/production/operator-shell";
import { StaffAccessPanel } from "@/components/production/staff-access-panel";
import { resolveStaffPage } from "@/lib/application/staff-page";
import { listProductionOrders } from "@/lib/db/production-repository";

export const dynamic = "force-dynamic";

function date(value: string | null) {
  return value ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value)) : "Pending";
}

export default async function DashboardOrdersPage() {
  const access = await resolveStaffPage("order:read");
  if (!access.granted) {
    return (
      <ScaffoldPage badge="Protected operations" eyebrow="Orders" title="Production orders are protected." description="Only active tenant staff can review customer-approved order snapshots.">
        <StaffAccessPanel code={access.code} next="/dashboard/orders" />
      </ScaffoldPage>
    );
  }
  const orders = await listProductionOrders(access.actor.tenantId);
  return (
    <OperatorShell
      actor={access.actor}
      eyebrow="Paid orders"
      title="Find every order without losing production context."
      description="This view contains only webhook-verified paid orders that own at least one production job."
    >
      <section className="operator-section">
        {orders.length === 0 ? (
          <div className="operator-empty"><PackageCheck aria-hidden="true" /><p>No paid production orders yet.</p></div>
        ) : (
          <div className="operator-order-grid">
            {orders.map((order) => (
              <Link href={`/dashboard/orders/${order.id}`} className="operator-order-card" key={order.id}>
                <span>{order.status.replaceAll("_", " ")}</span>
                <h2>{order.number}</h2>
                <p>{order.customerName ?? "Customer"} · {order.itemCount} {order.itemCount === 1 ? "item" : "items"}</p>
                <small>{order.productNames.join(", ")} · paid {date(order.placedAt)}</small>
                <strong>{order.jobs.length} production {order.jobs.length === 1 ? "job" : "jobs"}</strong>
                <ArrowUpRight aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </OperatorShell>
  );
}
