import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Product personalization and engraving FAQ",
  description:
    "Answers for Shopify merchants using Coordinate Studio for location personalization, engraving previews, production jobs, and SVG exports.",
  alternates: { canonical: "/faq" },
};

const faqItems = [
  {
    question: "What does Coordinate Studio add to a Shopify store?",
    answer:
      "Coordinate Studio adds a guided location-personalization experience to selected products. Shoppers approve a product-specific preview before the real Shopify variant is added to cart.",
  },
  {
    question: "Which products can I personalize?",
    answer:
      "You choose which Shopify products and variants to import. Each supported variant needs an approved product image, measured engraving area, safe margin, and preview placement before publication.",
  },
  {
    question: "Does Coordinate Studio replace Shopify checkout?",
    answer:
      "No. Shopify remains responsible for product price, discounts, tax, checkout, payment, customer records, and fulfillment.",
  },
  {
    question: "Are previews guaranteed to match the finished material?",
    answer:
      "Previews preserve the approved product image and calibrated placement, but screens cannot guarantee exact physical color, reflectivity, texture, or engraving depth. Operators must review the production file and completed item.",
  },
  {
    question: "Does the app control an engraving machine?",
    answer:
      "No. Coordinate Studio generates private SVG files and a production job for operator review. It does not send commands directly to engraving equipment.",
  },
  {
    question: "What customer data is copied from Shopify orders?",
    answer:
      "The production workflow stores the minimum order and design projection needed to fulfill personalization. It does not copy the buyer name, email, phone number, or shipping address into the production record.",
  },
  {
    question: "What happens when I reach my included SVG export allowance?",
    answer:
      "Until Shopify verifies the usage-billing meter, the app stops additional production exports at the plan allowance and directs the merchant to choose a higher plan. It never creates unbilled overage usage.",
  },
  {
    question: "What storefront requirement does the app have?",
    answer:
      "The first release requires a Shopify Online Store theme that supports theme app blocks. Products without the Coordinate Studio block remain ordinary Shopify products.",
  },
] as const;

export default function FaqPage() {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <LegalPage
      eyebrow="Merchant FAQ"
      title="Product personalization, engraving preview, and production answers."
      summary="Factual guidance for evaluating and operating Coordinate Studio with a Shopify Online Store."
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c") }}
      />
      {faqItems.map((item) => (
        <section key={item.question}>
          <h2>{item.question}</h2>
          <p>{item.answer}</p>
        </section>
      ))}
      <section>
        <h2>Need help with a specific store?</h2>
        <p>
          Review the <Link href="/merchant-setup">merchant setup guide</Link> or contact us through the{" "}
          <Link href="/support">support page</Link>. Never send passwords, access tokens, private coordinates, or full customer records.
        </p>
      </section>
    </LegalPage>
  );
}
