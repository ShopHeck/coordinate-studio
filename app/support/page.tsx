import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Support",
  description: "Get help with Coordinate Studio.",
};

export default function SupportPage() {
  return (
    <LegalPage
      eyebrow="Support"
      title="Help for storefront, design, and production workflows."
      summary="Send enough context to identify the workflow, but never include passwords, access tokens, private coordinates, or full customer records."
    >
      <section>
        <h2>Contact support</h2>
        <p>
          Email <a href="mailto:shopheckllc@gmail.com">shopheckllc@gmail.com</a>.
          Include your shop domain, the affected screen, a non-sensitive order
          label or request ID, what you expected, and what happened.
        </p>
      </section>

      <section>
        <h2>Response targets</h2>
        <ul>
          <li>Security, privacy, or production-blocking issue: initial response within one business day.</li>
          <li>Installation, billing, or storefront issue: initial response within two business days.</li>
          <li>General product guidance: initial response within three business days.</li>
        </ul>
        <p>These are response targets, not guaranteed resolution times.</p>
      </section>

      <section>
        <h2>Privacy and deletion</h2>
        <p>
          Use the <Link href="/data-deletion">data request page</Link> for
          access or deletion requests. Shopify customers should identify the
          merchant they purchased from, but should not email us sensitive order
          or identity documents until support provides a secure verification
          step.
        </p>
      </section>

      <section>
        <h2>Before production</h2>
        <p>
          Confirm the product and material, inspect spelling and coordinates,
          verify the engraving safe area, download the exact approved export,
          and complete the operator quality-control checklist. Stop production
          if any preview, product image, or file does not match.
        </p>
      </section>
    </LegalPage>
  );
}
