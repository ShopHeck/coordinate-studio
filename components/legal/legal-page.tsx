import type { ReactNode } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export function LegalPage({
  eyebrow,
  title,
  summary,
  children,
}: {
  eyebrow: string;
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="legal-shell">
        <header className="legal-hero">
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p>{summary}</p>
          <p className="legal-effective">Effective July 29, 2026 · Last updated July 29, 2026</p>
        </header>
        <article className="legal-content">{children}</article>
      </main>
      <SiteFooter />
    </>
  );
}
