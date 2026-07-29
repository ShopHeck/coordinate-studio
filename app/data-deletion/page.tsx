import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Data Access and Deletion",
  description: "Request access to or deletion of data processed by Coordinate Studio.",
};

export default function DataDeletionPage() {
  return (
    <LegalPage
      eyebrow="Data rights"
      title="Request access, correction, or deletion."
      summary="We minimize the information needed to begin a request and verify authority before disclosing or deleting records."
    >
      <section>
        <h2>Shopify customers</h2>
        <p>
          Contact the Shopify merchant that received your order. The merchant
          can initiate Shopify&apos;s customer data request or customer
          redaction process. Shopify then sends Coordinate Studio a signed
          request containing the resource identifiers needed to locate relevant
          records. We do not retain the raw webhook body.
        </p>
      </section>

      <section>
        <h2>Merchants and direct users</h2>
        <p>
          Email <a href="mailto:shopheckllc@gmail.com">shopheckllc@gmail.com</a>{" "}
          from the address associated with your account. State whether you want
          access, correction, deletion, or restriction. Include the shop domain
          or account email, but do not send passwords, API credentials, private
          coordinates, identity documents, or full payment information.
        </p>
      </section>

      <section>
        <h2>What happens next</h2>
        <ol>
          <li>We acknowledge the request and verify identity or merchant authority.</li>
          <li>We search only the tenant, shop, order, or account scope established by that verified authority.</li>
          <li>We provide the data, correct it, delete it, or explain a narrow legal-retention exception.</li>
          <li>We record hashed request evidence without copying the original customer contact fields into the compliance record.</li>
        </ol>
        <p>
          Shopify privacy actions are due within 30 days. Other verified
          requests are handled within the period required by applicable law.
        </p>
      </section>

      <section>
        <h2>Production and legal records</h2>
        <p>
          Some data may be temporarily isolated rather than immediately deleted
          when it is necessary for an active order, product-safety issue,
          dispute, fraud prevention, tax duty, or other legal requirement. We
          limit access and remove it when the reason expires. A pending internal
          review is not treated as a completed deletion.
        </p>
      </section>

      <section>
        <h2>More information</h2>
        <p>
          Read the full <Link href="/privacy">Privacy Policy</Link> or contact{" "}
          <a href="mailto:shopheckllc@gmail.com">shopheckllc@gmail.com</a>.
        </p>
      </section>
    </LegalPage>
  );
}
