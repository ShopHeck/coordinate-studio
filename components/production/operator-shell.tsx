import Link from "next/link";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/layout/site-header";
import { Badge } from "@/components/ui/badge";
import type { StaffActor } from "@/lib/security/staff-access";

export function OperatorShell({
  actor,
  eyebrow,
  title,
  description,
  children,
}: {
  actor: StaffActor;
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main>
      <SiteHeader />
      <section className="route-shell operator-route">
        <div className="operator-context">
          <Badge>Sprint 5 · live operations</Badge>
          <span>{actor.tenantName}</span>
          <span>{actor.role.replaceAll("_", " ").toLowerCase()}</span>
        </div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="route-lede">{description}</p>
        <nav className="operator-nav" aria-label="Operator workspace">
          <Link href="/dashboard">Overview</Link>
          <Link href="/dashboard/orders">Orders</Link>
          <Link href="/dashboard/production">Production queue</Link>
          <Link href="/dashboard/products">Products</Link>
          <Link href="/dashboard/privacy">Privacy</Link>
        </nav>
        {children}
      </section>
    </main>
  );
}
