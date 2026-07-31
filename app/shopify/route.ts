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
          <div class="shopify-app-intro">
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
              <h2 id="shopify-billing-title">Shopify-managed billing</h2>
              <p data-billing-message>Loading verified subscription state…</p>
            </div>
            <div class="shopify-billing-metrics">
              <article><small>Current plan</small><strong data-billing-plan>Checking…</strong><span data-billing-status></span></article>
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

          <section class="shopify-onboarding" aria-labelledby="shopify-onboarding-title">
            <div>
              <p class="eyebrow">Launch path</p>
              <h2 id="shopify-onboarding-title">From store connection to production-ready engraving</h2>
            </div>
            <ol>
              <li class="is-complete"><span aria-hidden="true">✓</span><div><small>Complete</small><strong>Secure Shopify workspace</strong><p>Session authentication, tenant ownership, and encrypted offline access are established automatically.</p></div></li>
              <li class="is-current"><span aria-hidden="true">2</span><div><small>Current</small><strong>Select products</strong><p>Choose only the Shopify products and variants that support personalization.</p></div></li>
              <li class="is-current"><span aria-hidden="true">3</span><div><small>Current</small><strong>Calibrate exact previews</strong><p>Define each engravable area against the original product photography and approve the render.</p></div></li>
              <li class="is-current"><span aria-hidden="true">4</span><div><small>Current</small><strong>Enable the product-page designer</strong><p>Add the responsive app block to the product template, then test one approved design through Shopify cart.</p><a class="shopify-theme-link" data-theme-editor-link href="#" target="_top">Open theme editor</a></div></li>
              <li><span aria-hidden="true">5</span><div><small>Production</small><strong>Generate the paid-order job</strong><p>Freeze the approved design and prepare an operator-reviewed engraving file after verified payment.</p></div></li>
            </ol>
          </section>

          <section class="shopify-product-studio" aria-labelledby="shopify-product-studio-title">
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
