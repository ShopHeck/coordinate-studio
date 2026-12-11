import { getServerEnv, integrationReadiness } from "@/lib/config/env";

export const dynamic = "force-dynamic";

const APP_BRIDGE_URL = "https://cdn.shopify.com/shopifycloud/app-bridge.js";

function escapeHtmlAttribute(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function documentHtml({ clientId, configured, embeddedLaunch }: { clientId?: string; configured: boolean; embeddedLaunch: boolean }) {
  const appBridgeHead = clientId && embeddedLaunch
    ? `<meta name="shopify-api-key" content="${escapeHtmlAttribute(clientId)}">
    <script src="${APP_BRIDGE_URL}"></script>`
    : "";
  const appNavigation = clientId && embeddedLaunch
    ? `<s-app-nav>
      <s-link href="#shopify-products">Products</s-link>
      <s-link href="#shopify-templates">Templates</s-link>
      <s-link href="#shopify-production">Orders &amp; production</s-link>
    </s-app-nav>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    ${appBridgeHead}
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>Coordinate Studio</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="/shopify-app.css">
  </head>
  <body>
    ${appNavigation}
    <main class="shopify-app-home" data-shopify-app data-configured="${configured ? "true" : "false"}" data-embedded-launch="${embeddedLaunch ? "true" : "false"}">
      <header class="shopify-app-header">
        <div class="shopify-app-brand"><span>CS</span><strong>Coordinate Studio</strong></div>
        <div class="shopify-app-security"><span aria-hidden="true">✓</span><span data-security-label>${embeddedLaunch ? "Verifying Shopify session" : "Open from Shopify Admin"}</span></div>
      </header>

      <section class="shopify-app-content" aria-live="polite">
        <section class="shopify-bootstrap-state" data-state="loading">
          <span class="shopify-loader" aria-hidden="true"></span>
          <p class="eyebrow">Secure setup</p>
          <h1>Opening your engraving workspace</h1>
          <p data-loading-message>Verifying your Shopify workspace…</p>
          <div class="shopify-loading-line" aria-hidden="true"><span></span></div>
        </section>

        <section class="shopify-bootstrap-state is-error" data-state="error" hidden>
          <span class="shopify-state-icon" aria-hidden="true">!</span>
          <p class="eyebrow">Setup needs attention</p>
          <h1>We couldn’t open the store workspace</h1>
          <p data-error-message>${configured ? "Coordinate Studio could not finish the secure store setup." : "The Shopify application environment is not configured yet."}</p>
          <button type="button" class="shopify-button" data-retry>Retry secure setup</button>
        </section>

        <section data-state="ready" hidden>
          <nav class="shopify-workspace-nav" aria-label="Coordinate Studio workspace">
            <a href="#shopify-home">Overview</a>
            <a href="#shopify-products">Products</a>
            <a href="#shopify-templates">Templates</a>
            <a href="#shopify-production">Orders & production</a>
          </nav>

          <div class="shopify-app-intro" id="shopify-home">
            <div>
              <p class="eyebrow">Shopify product studio</p>
              <h1><span data-shop-name></span> is securely connected.</h1>
              <p>Choose the products you personalize, register the engraving against their original photography, and publish only after every production gate passes.</p>
            </div>
            <span class="shopify-connection-pill"><span aria-hidden="true">✓</span><span data-connection-status></span></span>
          </div>

          <div class="shopify-context-grid">
            <article><small>Store</small><strong data-shop-name></strong><span data-shop-domain></span></article>
            <article><small>Workspace</small><strong data-tenant-name></strong><span data-actor-role></span></article>
            <article><small>Data access</small><strong>Products and paid orders</strong><span data-scopes></span></article>
            <article><small>Admin API</small><strong data-api-version></strong><span>GraphQL connection</span></article>
          </div>

          <section class="shopify-billing" aria-labelledby="shopify-billing-title">
            <div>
              <p class="eyebrow">Plan and usage</p>
              <h2 id="shopify-billing-title"><span id="shopify-billing">Shopify-managed billing</span></h2>
              <p data-billing-message>Loading verified subscription state…</p>
            </div>
            <div class="shopify-billing-metrics">
              <article><small>Current plan</small><strong data-billing-plan>Checking…</strong><span data-billing-status></span></article>
              <article><small>Published products</small><strong data-billing-products>—</strong><span data-billing-products-remaining></span></article>
              <article><small>Production exports</small><strong data-billing-usage>—</strong><span data-billing-overage></span></article>
            </div>
            <div class="shopify-billing-actions">
              <a class="shopify-theme-link" data-pricing-link href="#" target="_top" hidden>View plans in Shopify</a>
              <button class="shopify-button is-secondary" type="button" data-sync-billing>Refresh verified plan</button>
            </div>
          </section>

          <section class="shopify-availability" aria-labelledby="shopify-availability-title">
            <div>
              <p class="eyebrow">Storefront control</p>
              <h2 id="shopify-availability-title">Pause safely without removing the theme block</h2>
              <p data-availability-message>Checking the customer personalization status…</p>
            </div>
            <div class="shopify-availability-action">
              <span data-availability-status>Checking…</span>
              <button class="shopify-button is-secondary" type="button" data-toggle-availability disabled>Pause personalization</button>
            </div>
          </section>

          <section class="shopify-availability shopify-fee" aria-labelledby="shopify-fee-title">
            <div>
              <p class="eyebrow">Charge for personalization</p>
              <h2 id="shopify-fee-title">Personalization fee and required designs</h2>
              <p data-fee-message>Checking the personalization fee…</p>
              <ol class="shopify-fee-steps">
                <li>Fee: create a product such as “Engraving”, set its price, make it active on the Online Store, and tag it <code>cs-personalization-fee</code>. Then choose it here. Shoppers pay it once per personalized item.</li>
                <li>Required designs: tag products that must not sell without an approved design <code>cs-personalization-required</code>.</li>
                <li>Enforce both at checkout: in Shopify Admin open Settings › Checkout › Checkout rules, add “Coordinate Studio personalization rules”, and turn it on.</li>
              </ol>
            </div>
            <div class="shopify-availability-action">
              <span data-fee-status>Checking…</span>
              <button class="shopify-button is-secondary" type="button" data-choose-fee disabled>Choose fee product</button>
              <button class="shopify-button is-secondary" type="button" data-clear-fee hidden>Remove fee</button>
            </div>
          </section>

          <section class="shopify-availability shopify-fee" aria-labelledby="shopify-proofs-title">
            <div>
              <p class="eyebrow">After purchase</p>
              <h2 id="shopify-proofs-title">Show approved proofs to customers and staff</h2>
              <ol class="shopify-fee-steps">
                <li>Customers: in Shopify Admin open Settings › Checkout › Customize. On the Thank you page and the Order status page, add the “Coordinate Studio proof” block. It shows the exact approved engraving and stays hidden on orders without a design.</li>
                <li>Staff: open any order in Shopify Admin and add the “Coordinate Studio production” block. It shows each item’s proof, production status, and any open review issue.</li>
              </ol>
            </div>
          </section>

          <section class="shopify-onboarding" aria-labelledby="shopify-onboarding-title">
            <div>
              <p class="eyebrow">Launch path</p>
              <h2 id="shopify-onboarding-title">Set up your first personalized product</h2>
              <p data-onboarding-summary role="status">Checking your saved setup progress…</p>
              <p><a class="shopify-theme-link" href="/merchant-setup" target="_blank" rel="noopener">Step-by-step setup guide</a> · <a class="shopify-theme-link" href="/support" target="_blank" rel="noopener">Get setup help</a></p>
            </div>
            <ol data-onboarding-steps></ol>
            <a class="shopify-theme-link" data-theme-editor-link href="#" target="_top">Open theme editor</a>
          </section>

          <section class="shopify-product-studio" id="shopify-products" aria-labelledby="shopify-product-studio-title">
            <header>
              <div>
                <p class="eyebrow">Product setup</p>
                <h2 id="shopify-product-studio-title">Select, calibrate, approve, publish.</h2>
                <p>Shopify remains the source for the product image. Coordinate Studio stores one immutable copy and a bounded engraving registration.</p>
              </div>
              <span class="shopify-studio-status" data-studio-status>Loading products…</span>
            </header>

            <form class="shopify-product-search" data-product-search>
              <label for="shopify-product-query">Search Shopify products</label>
              <div>
                <input id="shopify-product-query" name="query" type="search" placeholder="Product name, vendor, type, or SKU">
                <button class="shopify-button" type="submit">Search</button>
              </div>
            </form>
            <p class="shopify-studio-message" data-studio-message hidden></p>
            <div class="shopify-source-grid" data-source-products></div>
            <div class="shopify-import-bar" data-import-bar hidden>
              <span><strong data-selection-count>0 selected</strong><small>Imports stay unpublished until calibration is approved.</small></span>
              <button class="shopify-button" type="button" data-import-selected disabled>Import selected products</button>
            </div>

            <div class="shopify-calibration-workspace" data-calibration-workspace></div>
          </section>

          <section class="shopify-templates" id="shopify-templates" aria-labelledby="shopify-templates-title">
            <header>
              <p class="eyebrow">Design templates</p>
              <h2 id="shopify-templates-title">Decide what shoppers fill in, and the limits.</h2>
              <p>Set each template's field labels, character limits, required fields, capital letters, fonts, and the smallest text height your machine engraves cleanly. Changes apply to new designs; approved orders keep the version they were approved with. Choose which templates each product offers under Product setup.</p>
            </header>
            <p class="shopify-templates-message" data-templates-message role="status" aria-live="polite">Loading templates…</p>
            <div class="shopify-template-list" data-template-list></div>
            <form class="shopify-template-create" data-template-create>
              <h3>New template</h3>
              <label>Layout<select name="layoutKey" data-template-layouts required></select></label>
              <label>Name<input name="name" maxlength="80" required placeholder="Couple's names"></label>
              <button class="shopify-button" type="submit">Create template</button>
            </form>
          </section>

          <section class="shopify-production-workspace" id="shopify-production" aria-labelledby="shopify-production-title">
            <header>
              <div>
                <p class="eyebrow">Paid orders</p>
                <h2 id="shopify-production-title">Review, export, and complete production.</h2>
                <p>Only Shopify-paid designs appear here. Every job keeps its customer-approved snapshot, explicit status history, private SVG versions, and quality-control result.</p>
              </div>
              <div class="shopify-production-summary">
                <span data-production-count>Loading production queue…</span>
                <button class="shopify-button" type="button" data-batch-prepare-export hidden>Prepare &amp; export queued jobs</button>
                <button class="shopify-button" type="button" data-batch-download-svgs hidden>Download ready SVGs (.zip)</button>
                <button class="shopify-button is-secondary" type="button" data-refresh-production>Refresh queue</button>
              </div>
            </header>
            <p class="shopify-production-message" data-production-message hidden></p>
            <div class="shopify-production-list" data-production-list aria-live="polite"></div>
          </section>
        </section>
      </section>
    </main>
    <script src="/shopify-app.js"></script>
  </body>
</html>`;
}

export function GET(request: Request) {
  const readiness = integrationReadiness();
  const configured = readiness.shopify && readiness.database;
  const clientId = configured ? getServerEnv().SHOPIFY_CLIENT_ID : undefined;
  const url = new URL(request.url);
  const embeddedLaunch = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(url.searchParams.get("shop") ?? "")
    && (url.searchParams.get("host")?.length ?? 0) > 0;

  return new Response(documentHtml({ clientId, configured, embeddedLaunch }), {
    headers: {
      "cache-control": "private, no-store",
      "content-security-policy": "frame-ancestors https://admin.shopify.com https://*.myshopify.com",
      "content-type": "text/html; charset=utf-8",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-content-type-options": "nosniff",
    },
  });
}
