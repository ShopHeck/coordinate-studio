import { ArrowRight, Check, Layers3, MapPin, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { DesignerPreview } from "@/components/designer/designer-preview";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const foundations = [
  {
    icon: MapPin,
    title: "Location to layout",
    description:
      "Capture a precise place, format its coordinates, and compose an engraving inside real production constraints.",
  },
  {
    icon: Layers3,
    title: "One shared engine",
    description:
      "The same tenant-aware catalog and design model powers storefront, operator dashboard, and kiosk experiences.",
  },
  {
    icon: ShieldCheck,
    title: "Production boundaries",
    description:
      "Payments, tenant access, SVG output, and job state changes stay deterministic, validated, and auditable.",
  },
];

export default function HomePage() {
  return (
    <>
    <main>
      <SiteHeader />
      <section className="hero-shell">
        <div className="hero-copy">
          <Badge>Customer + production workflow · Sprint 5</Badge>
          <p className="eyebrow">Meaningful places, made tangible</p>
          <h1>From a memory on the map to an engraving-ready design.</h1>
          <p className="hero-lede">
            Coordinate Studio gives customers a calm guided design experience
            and gives engraving teams the controls needed to produce with
            confidence.
          </p>
          <div className="hero-actions">
            <Button asChild size="lg">
              <Link href="/design/new">
                Start a design <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/dashboard">Open operator workspace</Link>
            </Button>
          </div>
          <ul className="trust-list" aria-label="Product promises">
            <li><Check aria-hidden="true" /> Guest-friendly creation</li>
            <li><Check aria-hidden="true" /> Millimeter-accurate output</li>
            <li><Check aria-hidden="true" /> Tenant-isolated operations</li>
          </ul>
        </div>
        <DesignerPreview />
      </section>

      <section className="foundation-section" aria-labelledby="foundation-title">
        <div className="section-heading">
          <p className="eyebrow">Built for the whole workflow</p>
          <h2 id="foundation-title">A product system, not a design toy.</h2>
          <p>
            Five completed sprints now connect the catalog, location designer,
            customer approval, server-priced cart, and verified payment workflow
            to an authorized, versioned production workflow.
          </p>
        </div>
        <div className="foundation-grid">
          {foundations.map(({ icon: Icon, title, description }) => (
            <article className="foundation-card" key={title}>
              <span className="icon-frame"><Icon aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="operating-strip" aria-label="Coordinate Studio operating model">
        <p>One platform</p>
        <div><strong>Storefront</strong><span>guided personalization</span></div>
        <div><strong>Studio</strong><span>catalog and production</span></div>
        <div><strong>Kiosk</strong><span>fast, touch-first sales</span></div>
      </section>
    </main>
    <SiteFooter />
    </>
  );
}
