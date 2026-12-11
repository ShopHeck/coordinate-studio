import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render(pathname = "/", init = {}) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, {
      ...init,
      headers: { accept: "text/html", ...init.headers },
    }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the merchant installation path without losing existing workspaces", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Shopify location personalization &amp; engraving \| Coordinate Studio<\/title>/i);
  assert.match(html, /Let customers put their place on your products/i);
  assert.match(html, /Start a design/i);
  assert.match(html, /operator workspace/i);
  assert.match(html, /href="https:\/\/apps\.shopify\.com\/coordinate-studio"[^>]*>Install on Shopify<\/a>/i);
  assert.match(html, /href="\/design\/new"/i);
  assert.match(html, /href="\/dashboard"/i);
  assert.match(html, /href="\/merchant-setup"/i);
  const text = html.replace(/<!--.*?-->/g, "");
  for (const value of ["$39", "$99", "$249", "$0.35", "$0.25", "$0.15", "1,500", "14-day trial"]) assert.ok(text.includes(value), value);
  assert.match(html, /Example shopper preview/i);
  assert.doesNotMatch(html, /release candidate|tenant-aware|deterministic/i);
  assert.doesNotMatch(html, /kiosk/i);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Your site is taking shape/i);
});

test("serves route shells and project-specific social metadata without a build-time font fetch", async () => {
  const [products, design, dashboard, layout, styles, og] = await Promise.all([
    render("/products"),
    render("/design/new"),
    render("/dashboard"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    access(new URL("../public/og.png", import.meta.url)),
  ]);

  assert.equal(products.status, 200);
  assert.equal(design.status, 200);
  assert.equal(dashboard.status, 200);
  const productsHtml = await products.text();
  assert.match(productsHtml, /Choose the canvas/i);
  assert.match(productsHtml, /data-product-model="bar-pendant"/i);
  const designHtml = await design.text();
  assert.match(designHtml, /Place the memory precisely/i);
  assert.match(designHtml, /Where did it happen/i);
  assert.match(designHtml, /Exact coordinates/i);
  assert.match(designHtml, /Decimal degrees/i);
  assert.match(designHtml, /data-product-model="bar-pendant"/i);
  assert.match(designHtml, /Preview mode/i);
  const dashboardHtml = await dashboard.text();
  assert.match(dashboardHtml, /Production authority begins with identity/i);
  assert.match(dashboardHtml, /Protected operations/i);
  assert.doesNotMatch(dashboardHtml, /Priority jobs|customerEmail|formattedCoordinates/i);
  assert.match(layout, /\/og\.png/);
  assert.match(layout, /x-forwarded-host/);
  assert.doesNotMatch(layout, /next\/font\/google/);
  assert.match(styles, /--font-display: "Iowan Old Style"/);
  assert.match(styles, /--font-sans: "Avenir Next"/);
  assert.equal(og, undefined);
});

test("serves public privacy, terms, support, and data-request guidance", async () => {
  const [privacy, terms, support, deletion] = await Promise.all([
    render("/privacy"),
    render("/terms"),
    render("/support"),
    render("/data-deletion"),
  ]);
  for (const response of [privacy, terms, support, deletion]) {
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  }
  assert.match(await privacy.text(), /Raw Shopify compliance webhook bodies: not retained/i);
  assert.match(await render("/privacy").then((response) => response.text()), /Stripe is never used for Shopify storefront purchases or merchant app fees/i);
  assert.match(await terms.text(), /Shopify remains authoritative/i);
  assert.match(await support.text(), /shopheckllc@gmail\.com/i);
  assert.match(await deletion.text(), /A pending internal review is not treated as a completed deletion/i);
});

test("serves factual merchant discovery resources and crawl boundaries", async () => {
  const [faq, setup, changelog, robots, sitemap] = await Promise.all([
    render("/faq"),
    render("/merchant-setup"),
    render("/changelog"),
    render("/robots.txt"),
    render("/sitemap.xml"),
  ]);
  for (const response of [faq, setup, changelog, robots, sitemap]) {
    assert.equal(response.status, 200);
  }

  const faqHtml = await faq.text();
  assert.match(faqHtml, /Does Coordinate Studio replace Shopify checkout/i);
  assert.match(faqHtml, /FAQPage/i);
  assert.match(await setup.text(), /From product import to an operator-reviewed engraving file/i);
  assert.match(await changelog.text(), /Shopify App Store launch candidate/i);

  const robotsText = await robots.text();
  assert.match(robotsText, /Disallow: \/dashboard\//i);
  assert.match(robotsText, /Sitemap: https:\/\/studio\.ourcoordinates\.com\/sitemap\.xml/i);
  assert.match(await sitemap.text(), /https:\/\/studio\.ourcoordinates\.com\/merchant-setup/i);
});

test("renders Sprint 3 design and authentication boundaries without credentials", async () => {
  const [projectResponse, signInResponse] = await Promise.all([
    render("/design/00000000-0000-4000-8000-000000000001"),
    render("/auth/sign-in?next=/account/designs"),
  ]);

  assert.equal(projectResponse.status, 200);
  assert.match(await projectResponse.text(), /Make the place unmistakably yours/i);
  assert.equal(signInResponse.status, 200);
  const signInHtml = await signInResponse.text();
  assert.match(signInHtml, /Keep the design with you/i);
  assert.match(signInHtml, /Supabase authentication is not configured/i);
});

test("renders Sprint 4 commerce boundaries without provider credentials", async () => {
  const [cartResponse, checkoutResponse, confirmationResponse] = await Promise.all([
    render("/cart"),
    render("/checkout"),
    render("/order/00000000-0000-4000-8000-000000000001/confirmation"),
  ]);
  assert.equal(cartResponse.status, 200);
  assert.match(await cartResponse.text(), /Every line is repriced on the server/i);
  assert.equal(checkoutResponse.status, 200);
  assert.match(await checkoutResponse.text(), /hands payment collection to Stripe/i);
  assert.equal(confirmationResponse.status, 200);
  assert.match(await confirmationResponse.text(), /never the redirect URL/i);
});

test("reports Sprint 12, labels fallback data, and fails closed for production", async () => {
  const [healthResponse, catalogResponse, productionResponse] = await Promise.all([
    render("/api/health"),
    render("/api/v1/catalog/products"),
    render("/api/v1/production/jobs"),
  ]);

  assert.equal(healthResponse.status, 200);
  const health = await healthResponse.json();
  assert.equal(health.sprint, 12);
  assert.equal(health.integrations.database, false);

  assert.equal(catalogResponse.status, 200);
  const catalog = await catalogResponse.json();
  assert.equal(catalog.meta.source, "preview");
  assert.equal(catalog.meta.persistent, false);
  assert.equal(catalog.included.templates.length, 6);

  assert.equal(productionResponse.status, 503);
  const production = await productionResponse.json();
  assert.equal(production.error.code, "STAFF_AUTH_NOT_CONFIGURED");
});

test("protects launch operations and both scheduled workers without credentials", async () => {
  const [operationsResponse, privacyWorkerResponse, billingWorkerResponse] = await Promise.all([
    render("/dashboard/operations"),
    render("/api/internal/workers/privacy"),
    render("/api/internal/workers/shopify-billing"),
  ]);
  assert.equal(operationsResponse.status, 200);
  assert.match(await operationsResponse.text(), /Launch signals are owner-controlled/i);
  assert.equal(privacyWorkerResponse.status, 401);
  assert.equal(billingWorkerResponse.status, 401);
});

test("serves an untrusted embedded product studio and fails closed before Shopify authentication", async () => {
  const [shellResponse, bootstrapResponse, calibrationResponse] = await Promise.all([
    render("/shopify?shop=untrusted.myshopify.com&host=untrusted"),
    render("/api/v1/shopify/session/bootstrap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
    render("/api/v1/storefront/calibration"),
  ]);

  assert.equal(shellResponse.status, 200);
  assert.match(shellResponse.headers.get("content-security-policy") ?? "", /frame-ancestors https:\/\/admin\.shopify\.com https:\/\/\*\.myshopify\.com/i);
  const shell = await shellResponse.text();
  assert.match(shell, /Shopify application environment is not configured yet/i);
  assert.match(shell, /Select, calibrate, approve, publish/i);
  assert.match(shell, /Shopify-managed billing/i);
  assert.match(shell, /Pause safely without removing the theme block/i);
  assert.match(shell, /data-toggle-availability/i);
  assert.match(shell, /Review, export, and complete production/i);
  assert.match(shell, /data-production-list/i);
  assert.match(shell, /data-onboarding-steps/i);
  assert.match(shell, /Checking your saved setup progress/i);
  assert.doesNotMatch(shell, /<small>Current<\/small>/i);
  assert.match(shell, /Orders & production/i);
  assert.match(shell, /data-embedded-launch="true"/i);
  assert.match(shell, /href="\/favicon\.svg"/i);
  const visibleShell = shell.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  assert.doesNotMatch(visibleShell, /untrusted\.myshopify\.com|customerEmail|accessToken|tenantId/i);

  assert.equal(bootstrapResponse.status, 503);
  const bootstrap = await bootstrapResponse.json();
  assert.equal(bootstrap.error.code, "SHOPIFY_EMBEDDED_NOT_CONFIGURED");
  assert.equal(calibrationResponse.status, 503);
  assert.equal((await calibrationResponse.json()).error.code, "STAFF_AUTH_NOT_CONFIGURED");
});

test("shows server-controlled Shopify lifecycle warnings to production operators", async () => {
  const [embeddedScript, embeddedStyles] = await Promise.all([
    readFile(new URL("../public/shopify-app.js", import.meta.url), "utf8"),
    readFile(new URL("../public/shopify-app.css", import.meta.url), "utf8"),
  ]);

  assert.match(embeddedScript, /if \(job\.internalNotes\)/);
  assert.match(embeddedScript, /Operator attention required/);
  assert.match(embeddedScript, /warning\.setAttribute\("role", "alert"\)/);
  assert.match(embeddedScript, /Shopify response needs review/);
  assert.match(embeddedScript, /Shopify access needs review/);
  assert.match(embeddedScript, /Partner API credential needs review/);
  assert.match(embeddedScript, /Shopify subscription access needs review/);
  assert.match(embeddedScript, /Configured app identity is not public/);
  assert.match(embeddedScript, /Review store identity was not found/);
  assert.match(embeddedScript, /Shopify subscription verification is not enabled/);
  assert.match(embeddedScript, /Configured app identity needs review/);
  assert.match(embeddedScript, /Connected store identity needs review/);
  assert.match(embeddedScript, /Partner API client permission needs review/);
  assert.match(embeddedScript, /Shopify subscription query is unavailable/);
  assert.match(embeddedScript, /Shopify subscription service returned an internal error/);
  assert.match(embeddedScript, /Product allowance unavailable until Shopify verifies the plan/);
  assert.match(embeddedScript, /Export allowance unavailable until Shopify verifies the plan/);
  assert.match(embeddedScript, /No billing or entitlement change was applied/);
  assert.match(embeddedStyles, /\.shopify-production-warning\s*\{/);
});

test("applies Shopify framing only to App Home and denies framing elsewhere", async () => {
  const proxy = await readFile(new URL("../proxy.ts", import.meta.url), "utf8");

  assert.match(proxy, /frame-ancestors https:\/\/admin\.shopify\.com https:\/\/\*\.myshopify\.com/);
  assert.match(proxy, /response\.headers\.delete\("x-frame-options"\)/);
  assert.match(proxy, /response\.headers\.set\("cache-control", "private, no-store"\)/);
  assert.match(proxy, /frame-ancestors 'none'/);
  assert.match(proxy, /response\.headers\.set\("x-frame-options", "DENY"\)/);
  assert.match(proxy, /referrer-policy/);
  assert.match(proxy, /permissions-policy/);
});

test("retires manual Shopify installation and redirects legacy entry points to App Home", async () => {
  const [connectResponse, installResponse, callbackResponse, signInResponse] = await Promise.all([
    render("/api/v1/storefront/shopify/connect", { method: "POST" }),
    render("/api/v1/storefront/shopify/install?shop=untrusted.myshopify.com"),
    render("/api/v1/storefront/shopify/callback?shop=untrusted.myshopify.com"),
    render("/auth/sign-in?next=/dashboard/products%3Fshopify%3Dinstall"),
  ]);

  assert.equal(connectResponse.status, 409);
  assert.equal((await connectResponse.json()).error.code, "SHOPIFY_INSTALL_FROM_SHOPIFY_REQUIRED");
  for (const response of [installResponse, callbackResponse]) {
    assert.equal(response.status, 303);
    assert.equal(new URL(response.headers.get("location")).pathname, "/shopify");
  }
  const signIn = await signInResponse.text();
  assert.match(signIn, /Customer account/i);
  assert.doesNotMatch(signIn, /Sign in, then connect your store|choose the Coordinate Studio business/i);
});

test("loads the current App Bridge only on the configured embedded route", async () => {
  const keys = [
    "SHOPIFY_CLIENT_ID",
    "SHOPIFY_CLIENT_SECRET",
    "STOREFRONT_CREDENTIAL_ENCRYPTION_KEY",
    "NEXT_PUBLIC_APP_URL",
    "DATABASE_URL",
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    SHOPIFY_CLIENT_ID: "embedded-test-client",
    SHOPIFY_CLIENT_SECRET: "embedded-test-secret",
    STOREFRONT_CREDENTIAL_ENCRYPTION_KEY: "embedded-test-envelope-key",
    NEXT_PUBLIC_APP_URL: "https://app.example.com",
    DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/test",
  });
  try {
    const [response, unauthenticated, unauthenticatedBilling, unauthenticatedProduction] = await Promise.all([
      render("/shopify?shop=fixture.myshopify.com&host=fixture-host"),
      render("/api/v1/shopify/session/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
      render("/api/v1/shopify/billing"),
      render("/api/v1/production/jobs", {
        headers: { authorization: "Bearer invalid-session-token" },
      }),
    ]);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<meta[^>]+name="shopify-api-key"[^>]+content="embedded-test-client"/i);
    assert.match(html, /https:\/\/cdn\.shopify\.com\/shopifycloud\/app-bridge\.js/i);
    const scriptTags = [...html.matchAll(/<script\b[^>]*>/gi)].map(([tag]) => tag);
    assert.ok(scriptTags.length >= 2);
    assert.match(scriptTags[0], /https:\/\/cdn\.shopify\.com\/shopifycloud\/app-bridge\.js/i);
    assert.doesNotMatch(scriptTags[0], /\s(?:async|defer|type)(?:\s|=|>)/i);
    assert.equal(
      scriptTags.filter((tag) => /https:\/\/cdn\.shopify\.com\/shopifycloud\/app-bridge\.js/i.test(tag)).length,
      1,
    );
    assert.equal(unauthenticated.status, 401);
    assert.equal((await unauthenticated.json()).error.code, "SHOPIFY_SESSION_TOKEN_MISSING");
    assert.equal(unauthenticatedBilling.status, 401);
    assert.equal(unauthenticatedProduction.status, 401);
    assert.equal((await unauthenticatedProduction.json()).error.code, "SHOPIFY_EMBEDDED_AUTH_REQUIRED");
    assert.match(html, /data-calibration-workspace/i);
    assert.match(html, /data-import-selected/i);
    assert.match(html, /data-billing-plan/i);
    assert.match(html, /data-billing-products/i);
    assert.match(html, /data-sync-billing/i);
    assert.match(html, /<s-app-nav>/i);
    assert.match(html, /<s-link href="#shopify-products">Products<\/s-link>/i);
    assert.match(html, /data-availability-status/i);
    assert.match(html, /data-production-list/i);
    assert.match(html, /data-refresh-production/i);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("direct App Home links recover without loading App Bridge outside Shopify", async () => {
  const previous = process.env.DATABASE_URL;
  const previousClientId = process.env.SHOPIFY_CLIENT_ID;
  const previousSecret = process.env.SHOPIFY_CLIENT_SECRET;
  const previousEnvelope = process.env.STOREFRONT_CREDENTIAL_ENCRYPTION_KEY;
  const previousUrl = process.env.NEXT_PUBLIC_APP_URL;
  Object.assign(process.env, {
    SHOPIFY_CLIENT_ID: "embedded-test-client",
    SHOPIFY_CLIENT_SECRET: "embedded-test-secret",
    STOREFRONT_CREDENTIAL_ENCRYPTION_KEY: "embedded-test-envelope-key",
    NEXT_PUBLIC_APP_URL: "https://app.example.com",
    DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/test",
  });
  try {
    const response = await render("/shopify");
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /data-embedded-launch="false"/i);
    assert.doesNotMatch(html, /https:\/\/cdn\.shopify\.com\/shopifycloud\/app-bridge\.js/i);
    assert.match(html, /href="\/favicon\.svg"/i);
    assert.match(html, /Open from Shopify Admin/i);
    assert.doesNotMatch(html, />Verified through Shopify</i);
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
    if (previousClientId === undefined) delete process.env.SHOPIFY_CLIENT_ID; else process.env.SHOPIFY_CLIENT_ID = previousClientId;
    if (previousSecret === undefined) delete process.env.SHOPIFY_CLIENT_SECRET; else process.env.SHOPIFY_CLIENT_SECRET = previousSecret;
    if (previousEnvelope === undefined) delete process.env.STOREFRONT_CREDENTIAL_ENCRYPTION_KEY; else process.env.STOREFRONT_CREDENTIAL_ENCRYPTION_KEY = previousEnvelope;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL; else process.env.NEXT_PUBLIC_APP_URL = previousUrl;
  }
});

test("rejects an invalid Shopify privacy signature before parsing or database access", async () => {
  const keys = [
    "SHOPIFY_CLIENT_ID",
    "SHOPIFY_CLIENT_SECRET",
    "STOREFRONT_CREDENTIAL_ENCRYPTION_KEY",
    "NEXT_PUBLIC_APP_URL",
    "DATABASE_URL",
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    SHOPIFY_CLIENT_ID: "privacy-test-client",
    SHOPIFY_CLIENT_SECRET: "privacy-test-secret",
    STOREFRONT_CREDENTIAL_ENCRYPTION_KEY: "privacy-test-envelope-key",
    NEXT_PUBLIC_APP_URL: "https://app.example.com",
    DATABASE_URL: "postgresql://invalid:invalid@127.0.0.1:1/unreachable",
  });
  try {
    const response = await render("/api/webhooks/storefront/shopify/compliance", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-shopify-hmac-sha256": "invalid",
        "x-shopify-shop-domain": "untrusted.myshopify.com",
        "x-shopify-topic": "customers/data_request",
        "x-shopify-webhook-id": "privacy-invalid-signature",
      },
      body: "{not-json",
    });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "INVALID_SHOPIFY_SIGNATURE");
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("ships fail-closed direct-route abuse controls with trusted subjects", async () => {
  const [policies, projectCreate, projectRoute, projectDesign, projectApproval, locationSearch, locationReverse, productionDownload] = await Promise.all([
    readFile(new URL("../lib/domain/security/request-rate-limit.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/design-projects/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/design-projects/[projectId]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/design-projects/[projectId]/design/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/design-projects/[projectId]/approve/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/locations/search/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/locations/reverse/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/production/files/[fileId]/download/route.ts", import.meta.url), "utf8"),
  ]);

  assert.match(policies, /designCreate:[\s\S]*scope:\s*"design-create"/);
  assert.match(policies, /locationSearch:[\s\S]*scope:\s*"location-search"/);
  assert.match(policies, /productionDownload:[\s\S]*scope:\s*"production-download"/);
  assert.match(projectCreate, /requestRateLimitPolicies\.designCreate/);
  assert.match(projectRoute, /requestRateLimitPolicies\.designRead/);
  assert.match(projectRoute, /requestRateLimitPolicies\.designMutation/);
  assert.match(projectDesign, /requestRateLimitPolicies\.designMutation/);
  assert.match(projectApproval, /requestRateLimitPolicies\.designApproval/);
  assert.match(locationSearch, /enforceNetworkRateLimit\(request, requestRateLimitPolicies\.locationSearch\)/);
  assert.match(locationReverse, /enforceNetworkRateLimit\(request, requestRateLimitPolicies\.locationSearch\)/);
  assert.match(productionDownload, /requestRateLimitPolicies\.productionDownload/);
  for (const route of [projectCreate, projectRoute, projectDesign, projectApproval, locationSearch, locationReverse, productionDownload]) {
    assert.match(route, /requestRateLimitErrorResponse/);
    assert.doesNotMatch(route, /(?:body|parsed|query)\.data\.tenantId|request\.headers\.get\(["']x-tenant-id/);
  }
});

test("keeps Shopify checkout and direct Stripe commerce mutually exclusive", async () => {
  const [cartRepository, stripeProvider, stripeReducer, storefrontScript, appHome, cartScript] = await Promise.all([
    readFile(new URL("../lib/db/cart-repository.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/integrations/payments/stripe.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/db/stripe-webhook-repository.ts", import.meta.url), "utf8"),
    readFile(new URL("../extensions/coordinate-studio/assets/coordinate-studio.js", import.meta.url), "utf8"),
    readFile(new URL("../app/shopify/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../extensions/coordinate-studio/assets/coordinate-studio-cart.js", import.meta.url), "utf8"),
  ]);

  assert.match(cartRepository, /source:\s*OrderSource\.DIRECT/);
  assert.match(cartRepository, /order:\s*\{\s*source:\s*OrderSource\.DIRECT\s*\}/);
  assert.match(stripeProvider, /commerceSource:\s*"DIRECT"/);
  assert.match(stripeReducer, /commerceSource:\s*z\.literal\("DIRECT"\)/);
  assert.match(stripeReducer, /order:\s*\{\s*source:\s*OrderSource\.DIRECT\s*\}/);
  // The Shopify Ajax cart handoff lives in the lazily loaded cart asset.
  assert.match(cartScript, /cart\/add\.js/);
  assert.doesNotMatch(storefrontScript, /stripe|\/api\/v1\/checkout-sessions/i);
  assert.doesNotMatch(cartScript, /stripe|\/api\/v1\/checkout-sessions/i);
  assert.doesNotMatch(appHome, /stripe|\/checkout/i);
});

test("ships minimum Shopify scopes, mandatory compliance topics, app proxy, and lifecycle webhooks", async () => {
  const [config, stagingConfig, productionConfig, nextConfig, extensionConfig, block, script, stylesheet, catalogManager, connectRoute, repository, privacyRoute, privacyMigration] = await Promise.all([
    readFile(new URL("../shopify.app.toml", import.meta.url), "utf8"),
    readFile(new URL("../shopify.app.staging.toml", import.meta.url), "utf8"),
    readFile(new URL("../shopify.app.production.toml", import.meta.url), "utf8"),
    readFile(new URL("../next.config.ts", import.meta.url), "utf8"),
    readFile(new URL("../extensions/coordinate-studio/shopify.extension.toml", import.meta.url), "utf8"),
    readFile(new URL("../extensions/coordinate-studio/blocks/coordinate-studio.liquid", import.meta.url), "utf8"),
    readFile(new URL("../extensions/coordinate-studio/assets/coordinate-studio.js", import.meta.url), "utf8"),
    readFile(new URL("../extensions/coordinate-studio/assets/coordinate-studio.css", import.meta.url), "utf8"),
    readFile(new URL("../components/storefront/shopify-catalog-manager.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/v1/storefront/shopify/connect/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/db/storefront-design-repository.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/webhooks/storefront/shopify/compliance/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../prisma/migrations/20260729143000_compliance_privacy_foundation/migration.sql", import.meta.url), "utf8"),
  ]);

  assert.match(config, /scopes\s*=\s*"read_products,read_orders,write_app_proxy"/);
  assert.match(config, /use_legacy_install_flow\s*=\s*false/);
  assert.match(config, /\[app_proxy\][\s\S]*url\s*=\s*"https:\/\/[^"]+\/api\/shopify\/storefront"[\s\S]*subpath\s*=\s*"coordinate-studio"/);
  assert.doesNotMatch(config, /\[app_proxy\][\s\S]*url\s*=\s*"\/api\/shopify\/storefront"/);
  assert.match(config, /topics\s*=\s*\[[^\]]*"products\/update"[^\]]*"products\/delete"[^\]]*"app\/uninstalled"[^\]]*\]/s);
  assert.match(config, /topics\s*=\s*\["orders\/paid"\][\s\S]*include_fields\s*=\s*\[[^\]]*"line_items"[^\]]*\]/s);
  assert.match(config, /uri\s*=\s*"https:\/\/[^"]+\/api\/webhooks\/storefront\/shopify"/);
  for (const appConfig of [config, stagingConfig, productionConfig]) {
    assert.match(appConfig, /compliance_topics\s*=\s*\[[^\]]*"customers\/data_request"[^\]]*"customers\/redact"[^\]]*"shop\/redact"[^\]]*\]/s);
    assert.match(appConfig, /topics\s*=\s*\["orders\/cancelled"\]/);
    assert.match(appConfig, /topics\s*=\s*\["refunds\/create"\]/);
    assert.doesNotMatch(appConfig, /read_customers|read_all_orders/);
  }
  for (const appConfig of [config, stagingConfig]) {
    assert.match(appConfig, /application_url\s*=\s*"https:\/\/staging-studio\.ourcoordinates\.com\/shopify"/);
    assert.match(appConfig, /uri\s*=\s*"https:\/\/staging-studio\.ourcoordinates\.com\/api\/webhooks\/storefront\/shopify\/compliance"/);
  }
  assert.match(productionConfig, /application_url\s*=\s*"https:\/\/studio\.ourcoordinates\.com\/shopify"/);
  assert.match(productionConfig, /uri\s*=\s*"https:\/\/studio\.ourcoordinates\.com\/api\/webhooks\/storefront\/shopify\/compliance"/);
  assert.ok(
    privacyRoute.indexOf("if (!await verifyShopifyWebhook") < privacyRoute.indexOf("const normalized = normalizeShopifyPrivacyRequest"),
    "privacy webhook must verify HMAC before parsing the body",
  );
  assert.doesNotMatch(privacyRoute, /payload\s*:\s*rawBody/);
  assert.match(privacyMigration, /ALTER TABLE "PrivacyRequest" ENABLE ROW LEVEL SECURITY/);
  assert.match(privacyMigration, /REVOKE ALL PRIVILEGES ON TABLE "PrivacyRequest" FROM authenticated/);
  assert.match(nextConfig, /incomingRequests:\s*\{\s*ignore:\s*\[\/\^\\\/shopify/);
  assert.match(extensionConfig, /type\s*=\s*"theme"/);
  assert.match(block, /"target":\s*"section"/);
  assert.match(block, /"templates":\s*\["product"\]/);
  assert.match(block, /data-coordinate-studio/);
  // The controller loads the cart handoff lazily instead of calling the Ajax cart itself.
  assert.match(script, /engine\.js","cart\.js"/);
  assert.doesNotMatch(script, /cart\/add\.js/);
  assert.match(script, /\.style\.objectFit=[^;]+\.preview\.transform\.imageFit/);
  assert.match(stylesheet, /container-type:\s*inline-size/);
  assert.match(stylesheet, /@container\s*\(max-width:\s*699px\)/);
  assert.match(stylesheet, /grid-template-columns:\s*minmax\(0,\s*\.95fr\)\s+minmax\(0,\s*1\.05fr\)/);
  assert.doesNotMatch(stylesheet, /grid-template-columns:[^;]*minmax\(320px/);
  assert.ok(Buffer.byteLength(script, "utf8") <= 10_000, "theme JavaScript must remain within Shopify's asset limit");
  assert.ok(Buffer.byteLength(stylesheet, "utf8") <= 12_500, "theme stylesheet must remain within the launch budget");
  // Small engraving areas are unreadable at photo scale; a magnified close-up mirrors the live art.
  assert.match(script, /cs-personalizer__zoom/);
  assert.match(stylesheet, /\.cs-personalizer__zoom>i\{inset:12px\}/);
  assert.doesNotMatch(catalogManager, /name="shopDomain"|action="\/api\/v1\/storefront\/shopify\/connect"/);
  assert.match(connectRoute, /SHOPIFY_INSTALL_FROM_SHOPIFY_REQUIRED/);
  assert.doesNotMatch(connectRoute, /buildShopifyAuthorizationUrl|normalizeShopifyShopDomain|createShopifyOAuthState/);
  // The cart property name is a shared domain constant used by approval and the checkout rule.
  assert.match(repository, /\[DESIGN_LINE_PROPERTY\]/);
  assert.match(
    await readFile(new URL("../lib/domain/storefront/personalization-fee.ts", import.meta.url), "utf8"),
    /DESIGN_LINE_PROPERTY = "_coordinate_studio_design"/,
  );
  assert.doesNotMatch(script, /unitPrice|priceCents|tenantId|customerEmail|analytics/i);
});
