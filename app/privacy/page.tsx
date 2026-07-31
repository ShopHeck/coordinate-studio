import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Coordinate Studio collects, uses, protects, and deletes data.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Privacy"
      title="Your meaningful places deserve careful handling."
      summary="This policy explains how Shop Heck LLC, operating Coordinate Studio, processes merchant, customer, design, location, and production data."
    >
      <section>
        <h2>Who controls the data</h2>
        <p>
          Shop Heck LLC operates Coordinate Studio. When a Shopify merchant uses
          the app, the merchant controls the customer data used for its store and
          Coordinate Studio processes that data to provide the service. For
          direct Coordinate Studio accounts, Shop Heck LLC controls the account
          and service data described here.
        </p>
      </section>

      <section>
        <h2>Data we process</h2>
        <ul>
          <li>Merchant account details, staff identity, store domain, app configuration, and authorization scopes.</li>
          <li>Selected product, variant, source image, template, and engraving-area configuration.</li>
          <li>Coordinates, place labels, personalization text, approvals, and production-ready design snapshots.</li>
          <li>For Shopify orders: opaque order and line identifiers, product and variant identifiers, price totals, currency, payment state, and a design reference.</li>
          <li>Operational records such as webhook IDs, audit events, errors, and security evidence.</li>
        </ul>
        <p>
          Coordinate Studio does not copy a Shopify buyer&apos;s name, email,
          phone number, billing address, or shipping address into its order
          projection. Mandatory privacy webhook bodies are processed in memory
          and are not retained.
        </p>
      </section>

      <section>
        <h2>Why we process it</h2>
        <p>
          We use this information to connect a merchant&apos;s storefront,
          import products the merchant selects, create and approve personalized
          designs, prepare production files, create production jobs, provide
          support, secure the service, and meet legal or privacy obligations. We
          do not use private coordinates or Shopify customer data for
          advertising, data brokerage, or model training.
        </p>
      </section>

      <section>
        <h2>Service providers</h2>
        <p>
          We use providers only where needed to operate the service, including
          Shopify for storefront and order events, Supabase for hosted
          PostgreSQL/authentication/storage, Vercel for application hosting,
          Stripe only for purchases from Shop Heck LLC&apos;s separate direct
          Coordinate Studio catalog, and Mapbox for place search and mapping.
          Stripe is never used for Shopify storefront purchases or merchant app
          fees; those remain in Shopify checkout and Shopify App Pricing. Each
          provider processes data under its own terms and our applicable
          agreement with it.
        </p>
      </section>

      <section>
        <h2>Retention</h2>
        <p>Our launch retention schedule is based on purpose and sensitivity:</p>
        <ul>
          <li>Raw Shopify compliance webhook bodies: not retained.</li>
          <li>Shopify OAuth credentials: removed when a shop disconnects or a verified shop-redaction request is received.</li>
          <li>Unpurchased guest designs and precise locations: scheduled for removal after 90 days of inactivity.</li>
          <li>Completed production design/location records: scheduled for removal or de-identification 180 days after completion, unless an active dispute or legal duty requires limited retention.</li>
          <li>Minimal financial and transaction records: up to seven years where needed for tax, accounting, fraud prevention, or legal obligations; unnecessary design/location data is not included in that long-term record.</li>
          <li>Privacy-request evidence containing hashed references rather than raw request data: 24 months.</li>
          <li>Backups: expire through the configured rolling backup lifecycle; deletion takes effect in live systems first and in backups as they rotate out.</li>
        </ul>
      </section>

      <section>
        <h2>Security and access</h2>
        <p>
          We use encrypted transport, encrypted provider credentials,
          server-derived tenant access, role checks, validation, audit records,
          and restricted database tables. Storefront requests do not control
          price, tenant, order status, or production output.
        </p>
      </section>

      <section>
        <h2>Your choices and rights</h2>
        <p>
          Depending on your location, you may ask to access, correct, delete, or
          restrict personal data. Shopify customers should normally begin with
          the merchant that received their order; Shopify then sends installed
          apps the required privacy event. Anyone may also use our{" "}
          <Link href="/data-deletion">data request instructions</Link>.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Email privacy and security questions to{" "}
          <a href="mailto:shopheckllc@gmail.com">shopheckllc@gmail.com</a>.
          We may verify your identity and authority before disclosing or
          deleting data.
        </p>
      </section>
    </LegalPage>
  );
}
