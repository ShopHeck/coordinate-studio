import type { Metadata } from "next";
import Link from "next/link";
import { MerchantHeader } from "@/components/marketing/merchant-header";
import { SiteFooter } from "@/components/layout/site-footer";
import styles from "@/components/marketing/merchant.module.css";
import { SHOPIFY_APP_STORE_URL } from "@/lib/domain/marketing/merchant-offer";

export const metadata: Metadata = {
  title: "Shopify product personalization setup guide",
  description: "Set up your first location-personalized Shopify product: import, calibrate the photo, enable the designer, and review a paid-order SVG.",
  alternates: { canonical: "/merchant-setup" },
};

export default function ShopifySetupPage() {
  return (
    <div className={styles.page}>
      <MerchantHeader />
      <main className={styles.guide}>
        <header>
          <p className={styles.availability}>First-product setup guide</p>
          <h1>Start with one product. Follow it all the way to an SVG.</h1>
          <p>From product import to an operator-reviewed engraving file. You’ll work inside Shopify Admin—no API keys or separate Coordinate Studio login needed.</p>
          <p>Before you start: have a clear photo, the physical engraving width and height in millimeters, and a Shopify theme that supports app blocks. Pick a product your team already engraves.</p>
          <p className={styles.terms}>Updated September 15, 2026</p>
        </header>
        <nav aria-label="Setup steps"><a href="#install">Install</a><a href="#import">Import</a><a href="#calibrate">Calibrate</a><a href="#theme">Enable designer</a><a href="#test">Test an order</a><a href="#production">Review SVG</a><a href="#help">Troubleshooting</a></nav>
        <section id="install">
          <h2>1. Install and choose a plan</h2>
          <ol><li>Open the Coordinate Studio listing and select <strong>Install</strong>. Select the store you want to connect.</li><li>Review Shopify’s access request and pricing terms, then approve your chosen plan. Plans start at $39 USD every 30 days with a 14-day trial; additional export charges apply.</li><li>Return to Coordinate Studio in Shopify Admin. In <strong>Plan and usage</strong>, select <strong>Refresh verified plan</strong> if the plan is not yet verified.</li></ol>
          <a className="button button-lg" href={SHOPIFY_APP_STORE_URL}>Install on Shopify</a>
          <p className={styles.check}>Check: your store name and the correct plan appear in the app. A trial or test plan is not proof of a collected charge.</p>
        </section>
        <section id="import">
          <h2>2. Import one product</h2>
          <ol><li>In <strong>Products</strong>, search for the item you want customers to personalize.</li><li>Select it, then choose <strong>Import selected products</strong>.</li><li>Find the imported product in the calibration workspace. Check the variant names and source photos.</li></ol>
          <p className={styles.check}>Check: the product is imported as a draft. Importing alone does not enable personalization for shoppers.</p>
        </section>
        <section id="calibrate">
          <h2>3. Align the preview and publish</h2>
          <ol><li>Choose the material, engraving templates, and correct product photo for each active variant.</li><li>Enter the measured engraving width, height, and safe margins in millimeters. Do not estimate physical dimensions from a photo.</li><li>Move and size the engraving overlay to the actual engravable face. Check its alignment against the physical item.</li><li>Select <strong>Save calibration</strong>, inspect it, then select <strong>Approve render</strong>. Repeat for every active variant.</li><li>When all readiness checks pass, select <strong>Publish product</strong>.</li></ol>
          <p className={styles.check}>Check: the product is published and the right photo and engraving area appear for each variant. Editing an approved calibration can return a product to draft for review.</p>
        </section>
        <section id="theme">
          <h2>4. Enable the storefront designer</h2>
          <ol><li>Use <strong>Open theme editor</strong> in Coordinate Studio.</li><li>Open the product template used by your selected product. In the product information area, add the <strong>Coordinate Studio</strong> app block.</li><li>Place it where shoppers can personalize before buying, then <strong>Save</strong> the theme.</li><li>Open the actual product page. Check that the designer appears on desktop and mobile, and that unrelated products retain their normal purchase flow.</li></ol>
          <p className={styles.check}>Manual check: opening the editor is not proof that the block is saved on the correct template. The app deliberately leaves this setup step marked “Manual check.”</p>
          <p>Use a duplicate or preview theme while testing if changing the live template could affect customers. Do not replace unrelated product templates.</p>
        </section>
        <section id="test">
          <h2>5. Follow one approved design through checkout</h2>
          <ol><li>Open the published product and choose the intended variant.</li><li>Use a public landmark or synthetic location. Choose the text and template, inspect the safe area, and approve the preview.</li><li>Add it to cart. Confirm the real variant and personalization stay together.</li><li>In a development or test store, complete checkout using Shopify’s supported test method. On a live store, coordinate a test with the owner first; do not change payment settings or create an unapproved charge.</li></ol>
          <p className={styles.check}>Check: the approved design is attached to the correct Shopify order. An abandoned or unpaid checkout must not create a production-ready job.</p>
        </section>
        <section id="production">
          <h2>6. Review and download the SVG</h2>
          <ol><li>Return to <strong>Orders &amp; production</strong>. If the paid order is delayed, select <strong>Refresh queue</strong>.</li><li>Review the saved, customer-approved design. Move the job to <strong>Ready</strong>.</li><li>Select <strong>Generate private SVG</strong>, then <strong>Download SVG</strong>.</li><li>Open it in your production software. Check physical dimensions, text, location, margins, and material settings before engraving.</li><li>Move the job through engraving and quality control. Use <strong>Pass quality control</strong> only after the physical result passes your checks.</li></ol>
          <p className={styles.check}>Check: the SVG matches the approved order. Coordinate Studio prepares files; it does not operate or certify your laser.</p>
        </section>
        <section id="help">
          <h2>If something doesn’t look right</h2>
          <details><summary>The wrong photo appears for a variant</summary><p>Check the variant’s image in Shopify, re-import the selected product, and choose the correct image in calibration. Recheck and approve the render before publishing.</p></details>
          <details><summary>The engraving is too high, too low, or too large</summary><p>Adjust the overlay’s position, width, height, and rotation against the product photo. Keep the physical millimeter measurements tied to the real item. Save and approve the revised render.</p></details>
          <details><summary>The designer is missing from the product page</summary><p>Confirm that the product is published in Coordinate Studio, personalization is not paused, and the saved app block is on the product’s actual template. Check the selected variant too.</p></details>
          <details><summary>The plan or production queue is not up to date</summary><p>Use Refresh verified plan or Refresh queue. If verification fails, keep the design unchanged and contact support. Repeatedly generating an export is not a billing or order-recovery method.</p></details>
          <details><summary>I need to pause new personalized orders</summary><p>Select Pause personalization in the app. The ordinary Shopify product and cart remain available. Resume when production capacity is ready; review any existing paid jobs separately.</p></details>
          <p><Link href="/support">Get setup help</Link> or <Link href="/faq">read the merchant FAQ</Link>. Include the store domain, product name, and step that failed. Do not email API keys, payment details, or customers’ private locations.</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
