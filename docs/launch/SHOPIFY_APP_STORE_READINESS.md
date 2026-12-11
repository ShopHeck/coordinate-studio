# Shopify App Store readiness matrix

**Audit date:** 2026-09-15
**Target:** Public Shopify App Store distribution  
**Closeout checklist:** `SHOPIFY_SUBMISSION_BLOCKERS_2026-08-01.md`
**Verdict:** Approved and Published. Shopify protected customer data access was
approved September 15, 2026. The owner authorized full visibility, and Shopify
now confirms the listing is Fully visible. The public listing is
https://apps.shopify.com/coordinate-studio. All 22 public production checks were
rerun successfully on September 15, and the existing review-store embedded app
loads with an active Studio plan and verified usage meter. New paying-merchant
onboarding and production billing enforcement remain the next checks in the
[launch plan](LAUNCH_PLAN_2026-09-15.md).

**September 4 submission evidence:** The exact reviewed
306-file source is live on separate staging and production deployments with an
identical SHA-256. The full source gate passes, all 31 strict staging checks
pass, all 22 public production checks pass, the reviewer screencast and listing
media are saved, reviewer access instructions are protected in Shopify, and the
machine-readable submission package has no pre-submission blocker. That
manifest is preserved as the historical submission snapshot; current approval
and visibility evidence is in `shopify-launch-status.json`.
Extended billing lifecycle coverage, qualified legal approval, and the Supabase
provider-restore rehearsal remain explicitly tracked launch-hardening work; they
must not be misrepresented as complete.

Production app version `coordinate-studio-production-2-rc` was released on
August 3 at 17:09 UTC. A clean Shopify-owned uninstall/reinstall on
`coordinate-studio-review.myshopify.com` then loaded the embedded workspace
without a separate login, and the no-charge Studio plan was reapproved. Shopify's
common-error automated gate now passes. The staging Shopify secret rotation,
reinstall, revocation, and overlap removal are also complete.

## Status key

- **Implemented:** Working code and repository evidence exist.
- **Partial:** Useful foundation exists, but the App Store acceptance path is incomplete.
- **Missing:** Required code or product behavior does not exist.
- **External:** Partner account, legal, listing, production service, or Shopify review work must be completed outside this repository.

## Executive position

| Area | Current position | Submission blocker |
| --- | --- | --- |
| Core design and production engine | Implemented foundation | No |
| Shopify catalog connection | Implemented foundation | No |
| Shopify-compliant installation and embedded admin | Implemented production foundation | No — Partner-owned public app and dedicated review store pass |
| Self-service merchant tenancy | Implemented development foundation | No |
| Product calibration and publication | Implemented development foundation | No — Sprint 8 accepted; shopper/paid-order surfaces are tracked below |
| Shopify storefront personalization block | Implemented and live-tested | No |
| Shopify cart, checkout, and paid-order loop | Implemented and live-tested | No |
| Shopify merchant billing | Implemented for submission; extended lifecycle remains launch hardening | No |
| Compliance and protected customer data | Technical acceptance passed; Shopify approved access September 15 | No |
| Production operations and launch hardening | Submission operations implemented; three post-submission hardening items tracked | No |
| App listing and review package | Published and Fully visible; verified September 15 | No |

## Detailed matrix

### A. Install, identity, and tenancy

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| A1 | Public distribution model selected | Implemented/external evidence | Public distribution was deliberately selected for Partner organization `Shop Heck LLC`; the separate merchant-owned staging app remains untouched | Complete |
| A2 | Install initiated only from Shopify | Implemented/staging-deployed | Manual shop entry and the pre-install Coordinate Studio sign-in are removed. Legacy connect returns `SHOPIFY_INSTALL_FROM_SHOPIFY_REQUIRED`; old install/callback links perform no exchange and recover to App Home. The permanent staging origin presents a clean Shopify Admin recovery action when opened outside an embedded session | Repeat clean Shopify-owned install/reconnect and capture private review evidence |
| A3 | Authentication occurs before app UI | Implemented | `/shopify` serves an untrusted skeleton and loads merchant data only after verified App Bridge bootstrap; the dedicated review store reaches its verified production workspace without a separate login or domain entry | Complete for review path |
| A4 | Embedded Shopify Admin experience | Implemented/staging-deployed | The Partner-owned app loads from `studio.ourcoordinates.com` inside the dedicated review store. Staging also exposes Products and Orders & production in the same App Bridge-authenticated shell; paid jobs, private SVG generation/download, explicit status transitions, and QC use server-derived Shopify tenant/capability authority without a second login | Repeat the real paid job through the embedded production closeout and keep monitoring Shopify's automated embedded checks |
| A5 | Shopify-managed scopes and token exchange | Implemented | Released production configuration and fresh public-app installation grant exactly `read_products`, `read_orders`, and `write_app_proxy` | Complete for current feature set |
| A6 | Self-service tenant bootstrap | Implemented | Two verified live shops each create/resolve one isolated tenant, active business-owner membership, merchant identity, and encrypted active connection | Reconfirm with production-like configuration |
| A7 | Reinstall and uninstall lifecycle | Implemented | Corrected CLI-managed `coordinate-studio-3` delivered `app/uninstalled`; processing disconnected the connection and cleared credential/scopes, then reinstall reused the eligible tenant only after fresh token exchange | Reconfirm against stable staging and monitor delivery |
| A8 | Cross-shop isolation | Implemented | Two live dev shops resolve distinct tenants; signed production actor checks permit own connections and deny cross-tenant reads. Both shops used the same account owner, so a second-user repetition remains desirable hardening | Repeat with a second real staff user before broad launch |

### B. Merchant product setup

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| B1 | GraphQL product import | Implemented | Shopify GraphQL adapter, mixed-media-safe picker, selected idempotent import, normalization, and live ready-asset retry pass | Reconfirm on stable staging and reconciliation worker |
| B2 | Immutable 1:1 source media | Implemented for review product | The same mirrored Shopify source and approved render profile drive setup, storefront approval, immutable paid-order snapshot, and queued production job | Recalibrate against a physically measured launch product before merchant beta |
| B3 | Render calibration administration | Implemented | Embedded and dashboard UIs plus save/approve routes support source asset, material, templates, mm geometry, safe margins, bounded transform, notes, optimistic versions, and approval audit; live approval passes | Reconfirm a physically measured product on stable staging |
| B4 | Production geometry and template mapping | Implemented | Server validates tenant-owned materials/templates, physical geometry, usable safe area, and every active variant before approval/publication | Prove one physically measured product on staging and production sample |
| B5 | Catalog publication controls | Implemented | Explicit publish/unpublish recomputes readiness; imports/webhooks never publish, edits return active products to draft, and live publish/unpublish passes | Reconfirm on stable staging |
| B6 | Theme-editor activation guidance | Implemented | Embedded setup exposes the verified-shop deep link; the review-store product template has the app block enabled | Complete |

### C. Shopify storefront and commerce loop

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| C1 | Theme app extension | Implemented | Released with production app version `coordinate-studio-production-1`; enabled and saved in the review-store product template | Complete for review path |
| C2 | Shopper personalization on merchant product pages | Implemented | The review product launches the signed-proxy designer against the exact approved asset/profile; a manual-coordinate design was approved on the live storefront | Complete for review path |
| C3 | Safe public design session | Partial | Short-lived hashed session is bound to verified shop/product/variant and revalidates publication; Sprint 11 rate limiting/live cross-shop evidence remain | Public session is shop/product scoped, rate limited, and rejects cross-shop references |
| C4 | Shopify cart integration | Implemented | The approved review design entered the real Shopify cart on the correct variant with the opaque private reference and non-sensitive approved label | Complete |
| C5 | Shopify checkout remains authority | Implemented | Shopify's test gateway completed the real development-store checkout; Coordinate Studio never set price, payment, customer, or fulfillment authority. Repository guards now explicitly restrict Stripe metadata, persistence, webhook reduction, and recovery to `Order.source = DIRECT` | Complete |
| C6 | Paid-order webhook | Implemented/live accepted + durable recovery | Final bracelet order #1002 exposed production schema drift when Shopify's authoritative shipping made the provider total differ from the minimal local projection. The reviewed provider-managed-total migration was applied, and operator-only reconciliation refetched Shopify-authoritative fields under a verified shop/tenant/capability boundary. The failed signed event produced exactly one job and finished; no raw body or buyer/fulfillment details were retained | Continue production monitoring; operator refresh safely reconciles one failed paid order without accepting browser shop, tenant, or order authority |
| C7 | Immutable Shopify order snapshot | Implemented | Paid lines resolve and freeze the exact approved schema-v2 design/media/render/store/product/variant binding in `OrderItem.designSnapshot` | Hosted acceptance passes valid, unknown, malformed, and cross-store cases |
| C8 | Production job creation and closeout | Implemented/live accepted | Final bracelet order #1002 completed ready state, one private SVG, byte/checksum verification, allowlisted-markup inspection, engraving, three-part QC, and completion. Production inspection confirms one immutable item, one job, one file, and no copied buyer name, email, or shipping address | Complete |
| C9 | Cancellation/refund policy | Implemented/live accepted | Real refund deliveries now cover all three states: #1002 queued work cancelled safely, #1003 active engraving remained active with a visible operator warning, and #1001 completed history remained completed with a warning. All refund webhooks processed cleanly and immutable history remained intact | Continue monitoring; repeat during final release-candidate screencast |

### D. Billing and entitlements

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| D1 | Shopify App Pricing plans | Pricing and hosted copy configured | The exact $39/$99/$249 monthly terms, 3/25/100 published-product limits, 50/300/1,500 included exports, $0.35/$0.25/$0.15 additional-export rates, 14-day trials, and `production_ready_export` meter are the v1 contract. Support ticket `69353522` resolved the meter defect. All hosted cards now show the six factual v1 features and no staff, location, or kiosk promises; save/reload verification passed | Preserve the approved plan contract and complete billable-event acceptance |
| D2 | Active subscription synchronization | Implemented/live reverified | The UI fails closed on authority errors. On August 12 the production billing worker processed three subscriptions with zero sync errors; the review store persisted a current verified `TRIALING` Studio projection with no sync error | Continue provider monitoring and retain fail-closed behavior |
| D3 | Upgrade/downgrade/cancel | Partial/live public switching accepted | On the organization-owned review store, declining Scale preserved Studio, approving Scale updated the verified entitlement, approving Starter downgraded it, and approving Studio plus **Refresh verified plan** restored the expected 300-export allowance. All changes used Shopify's hosted no-charge approval and required no reinstall or support. The automated harness covers the remaining states | Complete cycle-end cancellation, canceled/frozen/past-due, allowance denial/recovery, and metered usage against the public app |
| D4 | Usage ledger | Implemented/transport accepted; billing rejected in trial | A real production-ready SVG created a PII-free event, Shopify returned `202`, and the internal ledger recorded the receipt. Dev Dashboard rejected the App Billing Event with `PERIOD_CLOSED` because the 14-day trial has no current billing cycle. Four trial diagnostics were audit-voided and excluded from usage | Use a no-trial review-store-only contract or wait for the trial to end, then require both `202` and a successful App Billing Event; also rehearse retry/dead-letter recovery with the production worker |
| D5 | Feature entitlement enforcement | Implemented/observe | Server-owned published-product and export ceilings exist, both values are visible in App Home, and publish/export gates run on server-derived tenant authority. A verified usage meter permits paid overages; without it, the included export count becomes a hard allowance when enforcement is active. Default remains `observe` so incomplete external billing cannot regress rehearsals | Real plans pass acceptance, then set production to `enforce` and prove product/export denial, plan-change recovery, and metered overage behavior |

### E. Privacy, security, and operations

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| E1 | Minimum Shopify scopes | Implemented | Config requests only `read_products`, `read_orders`, and `write_app_proxy`; no `read_all_orders`, customer, or order-write scope. Paid payload uses an explicit top-level field allowlist | Reinstalled development store reports the exact granted set |
| E2 | Protected customer data request | Approved | Partner Dashboard reports Approved Sep 15, 2026 for Store management, with all 9 questions completed. Optional name, email, phone, and address fields remain unrequested | Complete for the current approved scope |
| E3 | Mandatory compliance webhooks | Pre-submission technical acceptance passed | All three config-managed topics and a raw-body-HMAC, deduplicated, tenant-resolved handler exist. Active version `coordinate-studio-production-2-rc` contains all privacy URLs; Shopify's common-error gate passed subscription/configuration and HMAC checks. On August 11, five final-candidate CLI deliveries covering all three official topics returned HTTP 200 on staging deployment `dpl_Ck6Wc6Hm7wqWdCz5URE4unfXQ2Bx`. The handler substitutes the official `{shop}` sample placeholder only from the verified header and still rejects arbitrary mismatches. Shopify documents that CLI samples do not test subscriptions, so the two evidence sources remain separate | Retain genuine customer/shop delivery references when they occur; never manufacture real customer data for review evidence |
| E4 | Shop/customer retention and erasure | Staging technical acceptance passed/provider recovery and legal pending | Typed 30-day queue, hashed evidence, immediate credential/identity removal, private merchant export, Storage API media purge, leased retries, and 90/180-day retention runners pass. The database flow now covers the official CLI sample shape, duplicate/HMAC/cross-shop checks, customer and shop redaction, and cleanup; authenticated workers and all strict queue checks pass. Backup expiry/replay and legal retention review remain | Complete provider restore/deletion replay and legal retention exceptions; retain genuine delivery outcomes when they occur |
| E5 | Token encryption | Implemented/rotation accepted | AES-GCM credential envelopes and tenant/shop context exist. The August 1 credential rotation completed without placing credential values in source or retained evidence; both production and staging embedded boundaries passed afterward | Continue scheduled rotation and reconnect drills |
| E6 | Rate limiting and abuse protection | Partial/hosted acceptance passed | Atomic PostgreSQL buckets with RLS/revocation cover Shopify storefront session/search/preview/approval, direct design create/read/write/approve, direct location lookup, tenant imports/exports/private downloads, verified-shop webhooks/compliance, and billing read/sync. A credential-free staging probe verified both public storefront routes return `429`, `Retry-After`, and limit `30`; the retry-safe acceptance is `npm run accept:staging-rate-limits`. Vercel draft `rule_coordinate_studio_public_api_observe_I8q48H` logs production public-API traffic and is staged for owner review. Native Vercel rate-limit actions are unavailable on the current plan, so application enforcement remains authoritative | Owner-review and publish the observation rule, monitor its traffic, and add an edge enforcement tier only if justified by measured abuse or a hosting-plan change |
| E7 | Content Security Policy / embedded framing | Partial/staging-embedded-accepted | `/shopify` sends no-store, frame-ancestor, referrer, and nosniff policy with an automated render assertion. The stable staging origin loads inside Shopify Admin for two stores | Complete storefront CSP/browser matrix and finalize broader production CSP |
| E8 | Logging, tracing, and alerting | Implemented/staging and production accepted | Owner-only `/dashboard/operations` aggregates tenant-scoped failures using stable codes only. Separate environment-bound Cloudflare Worker/D1 receivers use aggregate-only validation, bearer auth, replay/freshness guards, and 90-day retention. Production version `9b2fff07-e06f-42b8-80bd-b78183b4e8e1` accepted and acknowledged receipt `0e07a7c1-dfe2-445d-8ac5-f7b0428ac9e5`; all 22 production preflight checks pass | Continue ownership/on-call rehearsals and scheduled credential rotation |
| E9 | Durable background processing | Implemented/staging and production workers accepted; billable provider receipt pending | Privacy leases/retries/dead letters pass staging and production. On August 12 production privacy processed 8 jobs with zero failures/dead letters, while billing synchronized 3 subscriptions with zero errors. Paid-order reconciliation now provides an explicit tenant-bound, operator-triggered retry for one failed signed event. Immediate App Events transport succeeds; Shopify's billable cycle receipt remains pending | Prove a successful App Billing Event and retry/dead-letter recovery after a billable cycle opens |
| E10 | Backup and recovery rehearsal | Local technical drill passed/provider clone external | `DISASTER_RECOVERY_RUNBOOK.md` defines a 24-hour RPO, four-hour RTO, isolated restore, migration/schema checks, deletion-ledger replay before traffic, webhook replay, Storage verification, rollback, and evidence requirements. An isolated PostgreSQL 17 rehearsal applied all 17 migrations and passed privacy reducers, durable export/purge/retention, RLS, browser-role revocation, Storage contracts, and deletion replay; the temporary volume was destroyed. This does not substitute for Supabase's paid database-only Restore to a New Project flow | Owner-approve the provider clone cost, execute the staging backup clone, measure RPO/RTO, repeat deletion replay, and retain private evidence |
| E11 | Secret delivery | Implemented/rotation accepted | Staging has separate Supabase, Shopify, Vercel, database, service-role, encryption, session, cron, and alert boundaries. The newly exposed staging Shopify secret was replaced in scoped staging Infisical and Vercel, the primary staging store was uninstalled/reinstalled from a Shopify-owned surface, embedded and infrastructure checks passed, Shopify revoked the old value, and the temporary overlap was removed. Protected temporary files were deleted and no value was retained in source or evidence | Maintain least-privilege identities and repeat the rotation/reinstall drill on schedule |

### F. Listing, review, and launch operations

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| F1 | Production and staging domain/TLS | Implemented/source-identical | `https://staging-studio.ourcoordinates.com` and `https://studio.ourcoordinates.com` serve separate Ready Vercel projects with TLS. September 4 deployments `dpl_BNZmK95rzeGA7qhhWsr3njBiZH2L` and `dpl_7bptxs7B79xm2rvNBy4AnaDPaECF` carry the same 306-file SHA-256; staging passes 31 strict checks and production passes 22 public checks | Complete for submission candidate |
| F2 | Privacy policy | Partial/deployed | `/privacy` and the editable operations/retention contract are deployed and return 200; the policy explicitly separates Shopify checkout/App Pricing from the direct catalog's Stripe processor; policy is not counsel-approved | Counsel-reviewed policy linked publicly and in listing |
| F3 | Terms, support, and deletion contact | Partial/deployed | `/terms`, `/support`, and `/data-deletion` are deployed and return 200; terms explicitly preserve Shopify checkout/App Pricing authority; the support address and emergency contact exist. A provider-ready support/privacy inbox runbook defines routing, response targets, sender allowlisting, sensitive-data exclusions, escalation, and synthetic acceptance | Verify the mailbox filters, receipts, owner notifications, Shopify sender allowlisting, and backup-owner path; then obtain legal approval |
| F4 | Accurate App Store listing | Implemented | The saved listing has the factual app name, introduction, detailed merchant problem/solution copy, five unique listing features, category, English language, Online Store requirement, five search terms, SEO title/meta description, Mapbox integration, v1 plan comparisons, support/privacy/contact URLs, no-separate-login statement, reviewer instructions, FAQ, changelog, feature image, exact alt text, four uploaded images, and the verified unlisted screencast. Hosted plan cards match the six-feature source contract | Recheck the final Shopify summary before submission |
| F5 | Listing assets | Implemented/uploaded | The branded 1200×1200 icon, factual 1600×900 feature PNG, and three unique 1600×900 browser-chrome-free screenshots are saved in Shopify. They cover merchant calibration, shopper approval, and embedded paid production/SVG; Shopify reports no missing-image errors and the preview exposes four 1600×900 images with the manifest-locked alt text | Recheck the rendered listing after production promotion and before owner submission approval |
| F6 | Reviewer instructions and screencast | Implemented | The protected submission field contains deterministic install-to-SVG, pause/recovery, reinstall, and privacy-boundary steps without requiring a separate Coordinate Studio account. The 3:35 unlisted English walkthrough is saved and verified | Complete for submission candidate |
| F7 | Accessibility/browser/mobile QA | Partial/staging-browser pass | Direct designer passes desktop Chromium and 390 × 844 mobile playback with zero console errors/warnings and no horizontal document overflow. Direct App Home recovery also passes. `SHOPIFY_BROWSER_QA.md` records the remaining release-candidate matrix | Authenticated merchant, enabled/disabled storefront, buyer-to-SVG, keyboard, screen-reader, Safari, Firefox, and Shopify mobile paths pass |
| F8 | Performance budget | Partial/automated budget pass | Theme assets are block-scoped and pass raw/gzip budgets: 8.5 KB JavaScript, 10.7 KB CSS, 8.5 KB Liquid, 8.1 KB combined gzip. Remote/inline scripts, synchronous XHR/storage, sub-44px buttons, and missing reduced-motion handling fail the gate | Capture real enabled/disabled product network and Core Web Vitals evidence on the unlocked review storefront |
| F9 | Automated pre-submission checks | Passed | Every one of 31 strict staging checks and all 22 public production checks pass. The common-error and privacy-topic checks pass. The full source gate passes 50 test files / 173 tests and 18 rendered/security contracts. The strict manifest verifies the exact identical 306-file source fingerprint across the separate Vercel projects and reports no pre-submission blocker | Run Shopify's final portal checks and review the summary immediately before submitting |
| F10 | Controlled rollout/support readiness | Partial/live merchant control accepted | Owner/admin App Home has an audited tenant pause/resume switch. The review store visibly changed to **Personalization paused**, exposed **Resume personalization**, then returned to **Accepting personalized designs** after resume. Paused stores reject new design sessions while the ordinary Shopify product page and cart remain usable | Unlock the review storefront and capture the buyer-side paused-session denial plus ordinary product/cart continuity; document beta cohort/on-call/rollback ownership |

## Current reusable strengths

Do not rebuild these areas while closing the launch gaps:

- Tenant-scoped PostgreSQL/Prisma aggregates and authorization rules.
- Selected Shopify product import through GraphQL Admin API.
- Encrypted expiring tokens and raw-body webhook verification.
- Immutable source media and versioned render-profile identifiers.
- Guest design ownership, deterministic safe-area validation, and immutable approvals.
- Server-priced direct commerce model as a reference for Shopify-authoritative pricing boundaries.
- Idempotent production jobs, allowlist-built SVG, private storage, checksum verification, and QC state machine.
- Existing unit/integration patterns for tenant denial, webhook replay, immutable snapshots, and SVG security.

## Submission stop rule

Do not submit while any **Yes** blocker in the executive position remains. Limited-visibility App Store listings go through the same review requirements as fully visible listings, so limited visibility is not a shortcut around these gates.
