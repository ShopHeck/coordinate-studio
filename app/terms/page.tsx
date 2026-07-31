import type { Metadata } from "next";

import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms for using Coordinate Studio.",
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Terms"
      title="Clear production authority, clear responsibilities."
      summary="These terms govern access to Coordinate Studio, a service operated by Shop Heck LLC."
    >
      <section>
        <h2>Using the service</h2>
        <p>
          You must have authority to connect a storefront, manage its products,
          and submit the designs you provide. Keep account access secure and use
          Coordinate Studio only in compliance with applicable law, Shopify
          requirements, intellectual-property rights, and product-safety rules.
        </p>
      </section>

      <section>
        <h2>Design and production approval</h2>
        <p>
          Customers and merchants are responsible for verifying spelling,
          dates, locations, product selection, and personalization before
          approval. Coordinate Studio validates geometry and prepares files, but
          the operator remains responsible for material settings, machine
          safety, final inspection, and lawful production. The service does not
          directly control an engraving machine.
        </p>
      </section>

      <section>
        <h2>Shopify and other providers</h2>
        <p>
          Shopify remains authoritative for Shopify checkout, payment, taxes,
          fulfillment, refunds, and buyer records. The separate direct
          Coordinate Studio catalog can use Stripe for its own retail purchases,
          but never for a connected merchant&apos;s Shopify sale or app fee.
          Third-party services may be unavailable or change their APIs. We may
          pause an affected feature to protect data or production integrity.
        </p>
      </section>

      <section>
        <h2>Fees</h2>
        <p>
          Paid plan terms, trial details, usage limits, and applicable charges
          will be shown before a merchant accepts a charge. Shopify App Store
          billing is the sole authority for Shopify app subscriptions and usage
          fees. Stripe never bills a Shopify merchant for app access. Fees do
          not include a merchant&apos;s product, shipping, taxes, or production
          costs unless explicitly stated.
        </p>
      </section>

      <section>
        <h2>Acceptable use</h2>
        <p>
          Do not upload malicious content, probe another tenant, bypass access
          controls, misrepresent ownership, interfere with the service, or use
          the product to create unlawful, dangerous, deceptive, or infringing
          material. We may suspend access to prevent harm or investigate abuse.
        </p>
      </section>

      <section>
        <h2>Availability and changes</h2>
        <p>
          We work to provide a reliable service but do not promise uninterrupted
          availability. We may update features and these terms. Material changes
          will be communicated through the service or merchant contact channel
          before they take effect where required.
        </p>
      </section>

      <section>
        <h2>Disclaimers and liability</h2>
        <p>
          Coordinate Studio is provided on an “as available” basis to the extent
          permitted by law. Shop Heck LLC is not responsible for losses caused
          by an unapproved design, unsafe machine operation, merchant product
          claims, or third-party platform failures. Any liability limitations
          are subject to rights that cannot lawfully be waived.
        </p>
      </section>

      <section>
        <h2>Termination and contact</h2>
        <p>
          A merchant may uninstall or stop using the app. We may retain limited
          records as described in the Privacy Policy and will process verified
          deletion events. Questions may be sent to{" "}
          <a href="mailto:shopheckllc@gmail.com">shopheckllc@gmail.com</a>.
        </p>
      </section>
    </LegalPage>
  );
}
