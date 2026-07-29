import type { ReactNode } from "react";

import { SiteHeader } from "@/components/layout/site-header";
import { Badge } from "@/components/ui/badge";

type ScaffoldPageProps = {
  badge?: string;
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
};

export function ScaffoldPage({ badge = "Product roadmap", eyebrow, title, description, children }: ScaffoldPageProps) {
  return (
    <main>
      <SiteHeader />
      <section className="route-shell">
        <Badge>{badge}</Badge>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="route-lede">{description}</p>
        {children}
      </section>
    </main>
  );
}
