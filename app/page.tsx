import type { Metadata } from "next";
import { Check } from "lucide-react";
import Link from "next/link";
import { DesignerPreview } from "@/components/designer/designer-preview";
import { SiteFooter } from "@/components/layout/site-footer";
import { MerchantHeader } from "@/components/marketing/merchant-header";
import styles from "@/components/marketing/merchant.module.css";
import { formatUsdMinor, merchantPlans, SHOPIFY_APP_STORE_URL } from "@/lib/domain/marketing/merchant-offer";

export const metadata: Metadata = {
  title: { absolute: "Shopify location personalization & engraving | Coordinate Studio" },
  description: "Let Shopify shoppers personalize engraved gifts with meaningful locations. Use your product photos, customer-approved previews, and operator-reviewed SVG exports.",
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <div className={styles.page}>
      <MerchantHeader />
      <main>
        <section className={styles.hero}>
          <div>
            <p className={styles.availability}>Available on the Shopify App Store</p>
            <h1>Let customers put their place on your products.</h1>
            <p className={styles.lede}>Sell location-personalized gifts from your Shopify store. Shoppers choose a meaningful place and approve the preview. Your team gets the paid design and a clean SVG to review for engraving.</p>
            <div className={styles.actions}>
              <a className="button button-lg" href={SHOPIFY_APP_STORE_URL}>Install on Shopify</a>
              <Link className="button button-outline button-lg" href="#workflow">See how it works</Link>
            </div>
            <p className={styles.terms}>14-day trial. Plans from $39 USD every 30 days.<br />Additional export charges apply. Choose your plan in Shopify.</p>
          </div>
          <figure className={styles.preview}>
            <DesignerPreview />
            <figcaption>Example shopper preview. In your store, the design uses your imported product photo and approved engraving placement.</figcaption>
          </figure>
        </section>
        <ul className={styles.proof} aria-label="Built for your existing workflow">
          <li><Check aria-hidden="true" /> Your products and product photos</li>
          <li><Check aria-hidden="true" /> Checkout stays in Shopify</li>
          <li><Check aria-hidden="true" /> Private, operator-reviewed SVGs</li>
        </ul>
        <section className={styles.workflow} id="workflow" aria-labelledby="workflow-title">
          <h2 id="workflow-title">From their meaningful place<br />to your engraving bench.</h2>
          <p>For stores that engrave jewelry, coordinate gifts, and keepsakes. Start with one product you already know how to produce.</p>
          <ol>
            <li><h3>Set up the product once</h3><p>Import selected Shopify products. Measure each engraving area, align the preview to the product photo, and approve it before publishing.</p></li>
            <li><h3>Let shoppers make it theirs</h3><p>Customers find a place, add names or a message, and approve the exact design before adding the selected variant to Shopify cart.</p></li>
            <li><h3>Prepare the paid design</h3><p>Review the customer-approved order, generate its private SVG, and move the job through production and quality control. Your operator stays in charge.</p></li>
          </ol>
          <Link href="/merchant-setup">Follow the first-product setup guide</Link>
        </section>
        <section className={styles.pricing} id="pricing" aria-labelledby="pricing-title">
          <h2 id="pricing-title">Choose a plan for your product range.</h2>
          <p>Every plan includes the location designer, product-photo calibration, Shopify checkout handoff, and the operator-reviewed SVG workflow.</p>
          <div className={styles.plans}>
            {merchantPlans.map((plan) => (
              <article className={styles.plan} key={plan.key}>
                <h3>{plan.label}</h3>
                <p className={styles.price}><strong>{formatUsdMinor(plan.monthlyPriceMinor)}</strong><span>USD / 30 days</span></p>
                <ul>
                  <li>{plan.maxPublishedProducts.toLocaleString("en-US")} published personalized products</li>
                  <li>{plan.includedProductionExports.toLocaleString("en-US")} ready SVG exports per cycle</li>
                  <li>{formatUsdMinor(plan.additionalProductionExportPriceMinor)} per additional ready SVG export</li>
                  <li>{plan.trialDays}-day trial</li>
                </ul>
                <a className="button button-outline" href={SHOPIFY_APP_STORE_URL} aria-label={`Install on Shopify to choose ${plan.label}`}>Install and choose a plan</a>
              </article>
            ))}
          </div>
          <p className={styles.terms}>All prices are in USD. Shopify handles plan approval, recurring charges, and additional export usage charges. Recurring and usage charges are billed every 30 days. Review the terms shown in Shopify before approving.</p>
        </section>
        <section className={styles.help} aria-label="Getting started and production requirements">
          <div><h2>One product is a good place to start.</h2><p>Have a clear product photo, your measured engraving area, and a compatible Shopify product template ready. You don’t need API keys or a separate Coordinate Studio account.</p><Link className="button button-lg" href="/merchant-setup">Set up your first product</Link></div>
          <div><h2>Your operator has the final say.</h2><p>Coordinate Studio prepares SVG files; it does not control your laser. Check the file, dimensions, material, and machine settings in your existing production software before engraving.</p><Link href="/support">Get setup or production help</Link><br /><Link href="/faq">Read the merchant FAQ</Link></div>
        </section>
        <aside className={styles.existing} aria-label="Existing workspaces">
          <strong>Already using Coordinate Studio?</strong><a href="https://admin.shopify.com">Open Shopify Admin</a><Link href="/design/new">Start a design</Link><Link href="/dashboard">Open operator workspace</Link><Link href="/products">Browse products</Link>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
