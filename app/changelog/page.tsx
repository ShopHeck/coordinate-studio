import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Release notes for Coordinate Studio's Shopify personalization and engraving production workflows.",
  alternates: { canonical: "/changelog" },
};

export default function ChangelogPage() {
  return (
    <LegalPage
      eyebrow="Changelog"
      title="Coordinate Studio release notes."
      summary="A factual record of merchant, storefront, production, privacy, and billing changes."
    >
      <section>
        <h2>September 15, 2026 — Shopify App Store launch and merchant setup</h2>
        <ul>
          <li>Coordinate Studio is published and fully visible on the Shopify App Store.</li>
          <li>Added a direct installation path, clear plan allowances, and a first-product setup guide.</li>
          <li>Setup progress now reflects saved product and production state, with a separate manual check for theme placement.</li>
        </ul>
      </section>
      <section>
        <h2>August 1, 2026 — Shopify App Store launch candidate</h2>
        <ul>
          <li>Added hosted Starter, Studio, and Scale plan contracts with 14-day trials.</li>
          <li>Added hard export allowances whenever Shopify usage billing is not verified.</li>
          <li>Completed selected-product import, variant calibration, safe margins, and publication checks.</li>
          <li>Completed the theme app block, shopper preview, Shopify cart handoff, and immutable paid-design workflow.</li>
          <li>Completed private SVG generation, download controls, production status transitions, and quality checks.</li>
          <li>Added durable privacy export, media purge, and scheduled retention processing.</li>
        </ul>
      </section>
      <section>
        <h2>Launch note</h2>
        <p>
          Install through the <a href="https://apps.shopify.com/coordinate-studio">Shopify App Store</a> and follow the <Link href="/merchant-setup">setup guide</Link>. See the <Link href="/faq">merchant FAQ</Link> for current product boundaries.
        </p>
      </section>
    </LegalPage>
  );
}
