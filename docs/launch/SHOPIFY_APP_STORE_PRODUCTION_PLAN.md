# Coordinate Studio Shopify App Store production plan

**Plan date:** 2026-07-18  
**Goal:** Submit and launch a production-ready public Shopify app that lets engraving merchants sell coordinate-personalized products through their existing Shopify storefront and turn paid orders into immutable production files.

## Bottom line

Coordinate Studio is **not ready for App Store submission today**. The secure design/production engine and Shopify catalog adapter are valuable foundations. The critical missing product is the Shopify-native loop:

```text
Shopify install
  -> embedded merchant setup
  -> select and calibrate products
  -> enable theme app block
  -> shopper designs on Shopify product page
  -> Shopify cart and checkout
  -> verified paid-order event
  -> immutable production job and SVG
```

OAuth by itself does not make a Shopify app commercially complete or review-ready.

## The v1 promise

> Coordinate Studio lets an engraving business add location personalization to selected Shopify products, show shoppers an approved product-specific preview, preserve the approved design through Shopify checkout, and generate a production-ready SVG when the Shopify order is paid.

The first App Store listing must promise only this finished loop. Kiosk mode, AI design generation, multi-store marketplaces, machine control, and non-Shopify storefronts stay outside the v1 listing.

## Target user journeys

### Merchant

1. Install Coordinate Studio from a Shopify-owned surface.
2. Land immediately in the authenticated embedded app; no domain field or separate login appears first.
3. Begin a Shopify-billed trial and create the tenant automatically from verified shop/user context.
4. Select Shopify products to personalize.
5. For each visual variant, confirm source image, material, millimeter engraving area, safe margins, templates, and overlay calibration.
6. Publish only variants that pass server-side readiness checks.
7. Use a deep link to add the Coordinate Studio block to the product template in Shopify's theme editor.
8. Run a test design and add it to Shopify cart before enabling the product for shoppers.
9. Receive paid personalized orders in the embedded production queue, download SVGs, perform QC, and mark work complete.

### Shopper

1. Open a merchant-selected Shopify product.
2. Use the Coordinate Studio app block to search/select a location, choose a template, personalize, and preview the exact approved variant asset.
3. Confirm spelling, date, location, and layout.
4. Add the real Shopify variant to cart with an opaque approved design reference.
5. Complete ordinary Shopify checkout with Shopify-controlled price, discounts, tax, payment, customer record, and fulfillment.

### Production system

1. Verify and deduplicate the Shopify `orders/paid` event.
2. Resolve tenant from the verified permanent shop domain.
3. Load only personalized order lines and resolve their opaque design references.
4. Confirm product/variant/shop binding and freeze the exact approval, source-media, render-profile, and price context.
5. Create one versioned production job per personalized line exactly once.
6. Build SVG only from the immutable server snapshot and retain the existing operator/QC state machine.

## Critical path

The work is ordered by dependency. Do not begin listing production or submit for protected-data review before the corresponding product behavior exists.

### Milestone 0 — Lock the public-app architecture

**Outcome:** Everyone builds the same product and auth model.

- Adopt ADR 0002.
- Select **public distribution** deliberately in the Shopify Dev Dashboard.
- Create separate development, staging, and production Shopify apps/configurations.
- Keep installation and reconnection exclusively on Shopify-owned surfaces; legacy standalone routes perform no OAuth or token exchange.
- Define the exact launch plan handles and usage event: one billable event per production-ready export, never per preview or failed job.
- Define supported themes/browsers and the exact v1 product categories.

**Exit:** Architecture, distribution, pricing event, and v1 promise are signed off.

### Milestone 1 — Embedded install, identity, and self-service tenant

**Outcome:** A new merchant can install from Shopify and reach an authenticated empty workspace without support.

**Development status (2026-07-28):** Delivered and accepted across two live development stores. Corrected uninstall/reinstall and cross-store denial pass. A stable staging origin, clean/incognito cookie-restricted repetition, and preferably a second real Shopify staff user remain production-hardening gates.

- Create the embedded merchant application boundary with the current App Bridge loaded first.
- Verify Shopify session tokens on every embedded backend request.
- Implement Shopify-managed installation and token exchange for the minimum offline token.
- Atomically resolve/create `Tenant`, `StorefrontConnection`, application `User`, and owner `TenantMembership` from verified Shopify context.
- Remove manual shop-domain entry from the public install/configuration flow.
- Add reinstall, revoked-token, expired-token, and uninstall recovery.
- Add server-side route/capability guards based on verified shop plus application role; no client tenant/role authority.
- Update CSP/frame policy for the verified embedded context.

**Acceptance:** Fresh install works in Chrome incognito with third-party cookies blocked; another shop cannot open or mutate the tenant.

### Milestone 2 — Imported-product calibration and publication

**Outcome:** A merchant can make an imported Shopify variant genuinely preview-ready without code or database edits.

**Development status (2026-07-28):** Complete and accepted. The embedded and standalone-admin surfaces support source selection, material/templates, millimeter geometry, safe margins, bounded transforms, expected-version saves, immutable render approval, readiness, and explicit publish/unpublish. Live catalog browse, mixed Shopify media, two-tenant starter kits, RLS/browser-role revocation, server-only Storage mirroring, fail-closed behavior, approval, publication, and unpublication pass. Cross-surface shopper/production asset identity remains part of Milestones 3–4.

- Build source-media/variant selection controls.
- Build millimeter engraving-area and safe-margin editor.
- Build bounded overlay transform calibration against the immutable image.
- Add compatible-template assignment and preview validation at desktop/mobile breakpoints.
- Implement render-profile approval with actor, version, checksum, and supersession.
- Implement publication readiness reducer and explicit owner publish/unpublish action.
- Add review states for provider image/variant changes; sync cannot replace an approved profile silently.

**Acceptance:** An imported variant remains unavailable to the Shopify block until every deterministic gate passes; a changed Shopify image creates review work rather than changing the live preview.

### Milestone 3 — Theme app extension and shopper design handoff

**Outcome:** Shoppers personalize selected products inside the merchant's Shopify storefront without theme edits.

**Development status (2026-07-28):** Implemented locally. The product app block, signed app proxy, short-lived shop/product/variant-bound session, server previews, immutable approval, opaque Ajax cart handoff, graceful fallback, merchant deep link, migration, and regression tests are delivered. Shopify CLI deployment plus live desktop/mobile storefront/cart and outage acceptance remain before the milestone is development-accepted.

- Generate a theme app extension under `extensions/` with a product app block.
- Autofill the current product and load Coordinate Studio assets only when the block is present.
- Add a merchant deep link into the theme editor and an activation/test checklist.
- Bind public design creation to the resolved shop, selected product, and variant.
- Reuse the existing deterministic designer, safe-area validation, approvals, immutable asset, and render profile.
- Add Shopify cart handoff using the real Shopify variant/quantity and an opaque approved design reference.
- Keep raw coordinates and unrestricted personalization out of analytics and avoid putting sensitive payloads in cart attributes.
- Provide clear fallback/error states if Coordinate Studio is unavailable; do not break the product page or ordinary Shopify cart.

**Acceptance:** Supported desktop/mobile browsers complete product page → design → Shopify cart, and a disabled/uninstalled app leaves the theme usable.

### Milestone 4 — Paid Shopify order to production

**Outcome:** A verified paid Shopify order produces the correct immutable job exactly once.

- Add `read_orders` only with a documented minimum-use rationale.
- Request protected customer data level 1; do not request name/address/email/phone for v1.
- Add config-managed `orders/paid` and necessary cancellation/refund topics after reducers exist.
- Normalize a minimal order projection: shop/order/line/product/variant IDs, order label, quantity, payment state, and opaque design reference.
- Implement idempotent paid-order reducer, cross-shop denial, reordered-event handling, and manual exception queue.
- Reuse immutable `OrderItem.designSnapshot`, job state transitions, SVG exporter, private storage, checksum, and QC.
- Decide cancellation/refund behavior without allowing a late provider event to erase completed production history.

**Acceptance:** Duplicate/reordered events create one job; wrong-shop or unknown design references create no production output and surface a reviewable issue.

**Implementation status (updated August 1, 2026):** the reducer, minimal config
subscription, immutable order/item projection, schema-v2 production export,
RLS, and two-store acceptance are complete. The public app/review store pass a
real Shopify test checkout, signed paid-order delivery, and one queued job
without copied buyer identity/address data. The staging embedded app now exposes
the full private SVG/QC state machine without a second login; a real paid-job
closeout remains evidence work. Cancellation/refund reducers are implemented
and subscribed in staging. The protected-data questionnaire is truthfully saved
at 9/9 with no Level 2 identifying fields requested, but Shopify approval, real
compliance delivery, recovery evidence, and legal review remain submission
gates.

### Milestone 5 — Shopify billing and entitlements

**Outcome:** Merchants can trial, subscribe, change plans, and see usage through Shopify.

- Configure Starter, Studio, and Scale plans in Shopify App Pricing.
- Add active-subscription synchronization and verified plan handles.
- Implement upgrade, downgrade, cancel, reinstall, past-due, and trial-expiration behavior.
- Add server-enforced v1 feature entitlements for published products and usage.
  Staff-seat, multi-location, and kiosk entitlements remain post-launch work and
  must not appear in the v1 listing or hosted plan descriptions.
- Add an idempotent usage ledger keyed to the production export—not a browser action—and send App Events only after the internal commit.
- Show current plan, included usage, consumed usage, and projected overage inside the embedded app.
- Keep Stripe only for direct/non-Shopify Coordinate Studio business; never use it for public Shopify app charges.

**Acceptance:** Shopify test charges cover accept, decline, retry, upgrade, downgrade, cancellation, and reinstall without contacting support.

**Implementation status (Sprint 12):** subscription synchronization, strict
plan-handle mapping, embedded plan/usage visibility, server entitlement gates,
the export-keyed usage ledger, leased App Events dispatcher, bounded retries,
dead letters, and periodic canonical reconciliation are implemented. The
the approved $39/$99/$249 public Starter, Studio, and Scale recurring prices
and 50/300/1,500 listing disclosures are now saved in Shopify and implemented
locally with a meter-aware hard-cap fallback. Shopify's generic event-handle
creation error still blocks the `production_ready_export` meter and revised
graduated usage tiers.
Staging/production Partner authority, real upgrade/downgrade/cancel acceptance,
billable Dev Dashboard event evidence, and production `enforce` mode remain
open. `observe` is intentional until those external gates pass.

### Milestone 6 — Compliance, security, and operations

**Outcome:** The system can safely operate unattended in production and satisfy privacy requests.

- Implement raw-body HMAC verification and deduplication for `customers/data_request`, `customers/redact`, and `shop/redact`.
- Add durable compliance jobs and auditable completion within Shopify's required timeframe.
- Define/apply Shopify-specific retention: credentials, shop mappings, imported provider data, order projection, design location data, production/legal records, and backups.
- Add rate limits for install/auth, public designs, search, imports, webhooks, billing events, exports, and downloads.
- Add restrictive CSP, upload/media protections, webhook size/time limits, and abuse controls.
- Add durable queues/retries for media mirror, reconciliation, paid orders, billing, compliance, and production exports.
- Add structured redacted telemetry, SLOs, webhook lag, billing failure, queue age, storage/export error, and security alerts.
- Rehearse database/storage restore, token rotation, webhook replay, provider outage, and extension disable/rollback.
- Configure project-scoped secret delivery for dev/staging/production. Commands that require secrets run only through `infisical-agent-run -- <command>`; no populated env files or exported secret values enter source control.

**Acceptance:** Threat model, privacy test corpus, incident drills, restore rehearsal, load test, and failure injection pass on staging.

**Development status (2026-07-31):** The three compliance subscription declarations, verified
handler, hashed request/evidence model, owner-only queue, versioned resolution,
immediate credential/identity redaction, legal/support routes, and editable
retention/DPA documents are implemented. The development database migration,
RLS/revocation, valid/duplicate/invalid-HMAC/cross-shop request flow, customer
redaction, shop credential redaction, private merchant export, Storage API media
purge, leased retries, 90/180-day retention, 24-month evidence aggregation, and
fixture cleanup pass. Atomic HMAC-hashed/server-derived rate limits now cover
the Shopify install, storefront design, import, export, webhook, compliance,
and billing boundaries in Development. The isolated staging schema, private
Storage, two-store embedded boundary, and separately scoped authenticated
privacy scheduler pass. Sprint 12 adds field-limited cancellation/refund
reducers, an authenticated billing scheduler, owner-only redacted operations,
and strict staging gates. Direct design/location/download limits, real
compliance and billing-event delivery, external alerts, edge/firewall load
acceptance, production migrations, restore rehearsal, and counsel approval
remain before this milestone can pass.

### Milestone 7 — Listing, review package, and controlled launch

**Outcome:** Shopify reviewers can verify the complete product without assistance, then merchants can adopt it safely.

- Publish privacy policy, terms, support/deletion contact, status page, and emergency contact.
- Create accurate listing copy that states Online Store requirement, supported product/setup boundary, full pricing, and trial details.
- Produce a 1200×1200 icon, unique feature screenshots of shipped UI only, and a short end-to-end screencast.
- Prepare deterministic reviewer instructions and a development store with one pre-calibrated product plus a test purchase path.
- Run Shopify's automated review-page checks and current local self-review.
- Test install, billing, product setup, extension activation, buyer flow, paid order, production file, cancel/reinstall, compliance topics, and uninstall.
- Submit only when every blocker in the readiness matrix is closed.
- Launch to a small monitored cohort first; keep an extension disable switch, manual production fallback, and named incident owner.

**Acceptance:** Reviewer completes the journey without 4xx/5xx/redirect loops, hidden setup, unsupported claims, or staff intervention.

**Sprint 12 status (updated 2026-08-01):** Accurate v1-only listing copy,
five discovery terms, web-search title/description, five detailed capabilities,
six-point public plan comparisons, screenshot alt text, the 1600×900 media brief,
timestamped reviewer screencast, staged evidence table, infrastructure preflight,
and fail-closed strict preflight are editable project files. Shopify saved and
reloaded the optimized textual listing. New public FAQ, setup-guide, changelog,
robots, and sitemap routes are implemented locally. Final deployment of those
resources, release-candidate screenshots/video, secure review credentials,
Shopify automated checks, and final submission remain external acceptance.

## Recommended delivery sequence

These are engineering effort ranges, not calendar promises or Shopify review-time estimates.

| Delivery sprint | Milestones | Focused engineering estimate |
| --- | --- | ---: |
| Shopify Sprint 7 | 0–1 | 5–8 days |
| Shopify Sprint 8 | 2 | 6–10 days |
| Shopify Sprint 9 | 3 | 8–12 days |
| Shopify Sprint 10 | 4 | 6–9 days |
| Shopify Sprint 11 | 5–6 | 8–13 days |
| Shopify Sprint 12 | 7 | 4–7 days plus external review |

Expected implementation effort is roughly **37–59 focused engineering days** before Shopify's external review time. The theme/storefront loop, billing, protected-data requirements, and production operations are real product work; compressing them into a submission-only sprint would create review and merchant risk.

## Release environments

| Environment | Stores | Billing | Data | Purpose |
| --- | --- | --- | --- | --- |
| Development | Transfer-disabled development stores | Test | Disposable fixtures | Daily implementation and webhook/theme tests |
| Staging | Dedicated review-like development store | Test | Synthetic only | Full install/reinstall/billing/order/compliance acceptance |
| Production | Approved merchant stores | Live Shopify App Pricing | Tenant production data | Controlled cohort then public availability |

No environment may share provider credentials, webhook secrets, encryption keys, storage buckets, or billing configuration with another environment.

**Staging status (2026-07-31):** Implemented with Supabase project `cvfigwholxcaspzuyagn`, Vercel project `coordinate-studio-staging`, permanent origin `https://staging-studio.ourcoordinates.com`, Shopify app `403502268417`, active version `coordinate-studio-staging-1`, and the dedicated `Coordinate Studio Dev` plus `Coordinate Studio Isolation` stores. Database/Auth/Storage, app credentials, credential encryption, session hashing, and cron delivery are scoped through Infisical Staging. Shopify App Pricing Partner credentials and lifecycle acceptance are intentionally still absent; staging remains `observe` until that separate authority exists and passes the lifecycle matrix.

## Submission definition of done

Submission is authorized only when:

- Public install begins on Shopify and authenticates before app UI.
- Embedded admin works without third-party cookies.
- A new merchant self-provisions without database/engineering help.
- One imported product is calibrated, published, and enabled through a theme app extension.
- A shopper designs it, adds the actual variant to Shopify cart, and completes Shopify checkout.
- A verified paid order creates one immutable production job and safe SVG.
- Shopify App Pricing handles trial and every plan lifecycle.
- Compliance webhooks, protected-data review, privacy policy, retention, and deletion are complete.
- Production monitoring, rate limits, CSP, queues, backup/restore, and incident procedures are proven.
- Listing assets, pricing, claims, reviewer instructions, and screencast match the shipped product.
- Two-store tenant isolation and uninstall/reinstall are verified end to end on production-like staging or production configuration.
- Shopify's automated checks pass on the production configuration.

## Official source checklist

- [App Store requirements](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)
- [Distribution models](https://shopify.dev/docs/apps/launch/distribution)
- [Review process](https://shopify.dev/docs/apps/launch/app-store-review/review-process)
- [Prepare and pass review](https://shopify.dev/docs/apps/launch/app-store-review/pass-app-review)
- [Session tokens](https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens)
- [Token exchange](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/token-exchange)
- [Theme app extensions](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions)
- [Shopify App Pricing](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing)
- [Privacy compliance webhooks](https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance)
- [Protected customer data](https://shopify.dev/docs/apps/launch/protected-customer-data)
