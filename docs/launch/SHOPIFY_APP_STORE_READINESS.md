# Shopify App Store readiness matrix

**Audit date:** 2026-07-31
**Target:** Public Shopify App Store distribution  
**Verdict:** Not submission-ready. The Partner-owned public app, permanent
production origin, embedded merchant setup, storefront buyer loop, real test
checkout, paid-order production handoff, Development App Pricing verification,
public legal/support routes, and the first durable rate-limit layer now work.
The July 31 local-code self-review records 31 likely passes, zero likely
failures, and three items requiring external or human review. The complete
billing lifecycle, protected-data approval, production operations, legal
approval, listing/reviewer package, and remaining review attestations still
block submission.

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
| Shopify merchant billing | Partial; Development acceptance passed | **Yes** |
| Compliance and protected customer data | Partial; Development controls passed | **Yes** |
| Production operations and launch hardening | Partial | **Yes** |
| App listing and review package | External/missing | **Yes** |

## Detailed matrix

### A. Install, identity, and tenancy

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| A1 | Public distribution model selected | Implemented/external evidence | Public distribution was deliberately selected for Partner organization `Shop Heck LLC`; the separate merchant-owned staging app remains untouched | Complete |
| A2 | Install initiated only from Shopify | Implemented/staging-deployed | Manual shop entry and the pre-install Coordinate Studio sign-in are removed. Legacy connect returns `SHOPIFY_INSTALL_FROM_SHOPIFY_REQUIRED`; old install/callback links perform no exchange and recover to App Home. The permanent staging origin presents a clean Shopify Admin recovery action when opened outside an embedded session | Repeat clean Shopify-owned install/reconnect and capture private review evidence |
| A3 | Authentication occurs before app UI | Implemented | `/shopify` serves an untrusted skeleton and loads merchant data only after verified App Bridge bootstrap; the dedicated review store reaches its verified production workspace without a separate login or domain entry | Complete for review path |
| A4 | Embedded Shopify Admin experience | Implemented | The Partner-owned app loads from `studio.ourcoordinates.com` inside the dedicated review store and authenticated embedded product-studio calls pass | Keep monitoring Shopify's automated embedded checks |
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
| C6 | Paid-order webhook | Implemented | Shopify monitoring records one successful `orders/paid` delivery and zero failures; the live database records the minimal projection | Continue monitoring and alerting in Sprint 11 |
| C7 | Immutable Shopify order snapshot | Implemented | Paid lines resolve and freeze the exact approved schema-v2 design/media/render/store/product/variant binding in `OrderItem.designSnapshot` | Hosted acceptance passes valid, unknown, malformed, and cross-store cases |
| C8 | Production job creation | Implemented for ingestion | The real Shopify test checkout produced exactly one immutable item and one queued production job with zero review issues; hosted replay tests remain green | Complete the operator export/QC repetition before submission |
| C9 | Cancellation/refund policy | Implemented/staging-released | Field-limited reducers aggregate refund quantity, cancel only unstarted/safely stoppable work, add operator warnings to active/completed work, preserve immutable snapshots, and prevent late paid replay from reactivating cancelled history. Staging version `staging-submission-2026-07-31` subscribes to both topics | Prove real cancellation/refund deliveries and operator outcomes on synthetic staging orders |

### D. Billing and entitlements

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| D1 | Shopify App Pricing plans | Partial/external | Owner-approved public handles `starter`, `studio`, and `scale` now exist at $29/$79/$199 monthly with 14-day trials, `/shopify` redirects, free development-store testing, and saved factual listing disclosures. Shopify rejected the exact `production_ready_export` handle twice with `Error creating event handle`, so the plans intentionally have no active usage charge yet. Runtime mappings also remain unpromoted | Resolve Shopify's meter-creation error, add the approved graduated usage tiers, promote exact mappings, and test each plan at no charge on the organization-owned development store |
| D2 | Active subscription synchronization | Implemented/development-accepted | A Manage-apps-only Partner client and Development configuration returned the review store's real `ACTIVE` 30-day Studio contract; the safe projection was persisted and the extended lifecycle harness passed a live idempotent refresh with no pending plan or scheduled cancellation | Configure a separately authorized production Partner client, rerun acceptance against the approved public plans, then promote |
| D3 | Upgrade/downgrade/cancel | Partial | First private-plan acceptance and canonical refresh exist. The live harness now deterministically verifies first approval, decline, upgrade, pending downgrade, scheduled/completed cancellation, reinstall, recovery, and metered usage; public-plan cases have not run | Execute every stage against the public app's no-charge development-store contracts without support or database intervention |
| D4 | Usage ledger | Implemented/staging-provider event pending | A Shopify-backed ready SVG creates one event. Immediate post-commit delivery plus a daily leased fallback use bounded retry/dead-letter state, a Shopify-safe idempotency key, short-lived App Events authority, and a PII-free quantity. The hosted staging worker confirms App Events configuration and a clean queue | Generate a real staging export, obtain Shopify `202`, confirm a billable App Billing Event in Dev Dashboard, and rehearse retry/dead-letter recovery |
| D5 | Feature entitlement enforcement | Implemented/observe | Server-owned ceilings and publish/export gates exist; default remains `observe` so incomplete external billing cannot regress the live path | Real plans pass acceptance, then set production to `enforce` and prove denial/upgrade recovery |

### E. Privacy, security, and operations

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| E1 | Minimum Shopify scopes | Implemented | Config requests only `read_products`, `read_orders`, and `write_app_proxy`; no `read_all_orders`, customer, or order-write scope. Paid payload uses an explicit top-level field allowlist | Reinstalled development store reports the exact granted set |
| E2 | Protected customer data request | Partial/external | Public distribution and the level 1 `Store management` purpose are selected; development access allowed the live order test. Shopify still marks the review request incomplete. Level 2 name/address/email/phone fields remain unrequested | Complete the truthful data-protection questionnaire only after retention, merchant agreements, consent, and policy controls exist |
| E3 | Mandatory compliance webhooks | Partial/development-accepted | All three config-managed topics and a raw-body-HMAC, deduplicated, tenant-resolved handler exist. The hosted development flow passes valid, duplicate, invalid-HMAC, cross-shop, customer-redact, and shop-redact checks without retaining raw customer payload | Repeat on staging, release the Shopify version, and prove real Shopify delivery logs |
| E4 | Shop/customer retention and erasure | Partial/staging-infrastructure-accepted | Typed 30-day queue, hashed evidence, immediate credential/identity removal, private merchant export, Storage API media purge, leased retries, and 90/180-day retention runners pass Development. Isolated staging migrations, private Storage behavior, and authenticated scheduling pass; real Shopify redaction delivery, backup expiry/replay, and legal review remain | Rehearse real export/redaction/purge delivery with audit evidence and legal retention exceptions |
| E5 | Token encryption | Implemented | AES-GCM credential envelopes and tenant/shop context exist | Rotation/reconnect runbook tested without credential exposure |
| E6 | Rate limiting and abuse protection | Partial/staging-deployed | Atomic PostgreSQL buckets with RLS/revocation cover Shopify storefront session/search/preview/approval, direct design create/read/write/approve, direct location lookup, tenant imports/exports/private downloads, verified-shop webhooks/compliance, and billing read/sync. Subjects are HMAC-hashed or server-derived; persistence failures fail closed | Add provider-edge firewall rules, hosted load/failure tests, and alerts |
| E7 | Content Security Policy / embedded framing | Partial/staging-embedded-accepted | `/shopify` sends no-store, frame-ancestor, referrer, and nosniff policy with an automated render assertion. The stable staging origin loads inside Shopify Admin for two stores | Complete storefront CSP/browser matrix and finalize broader production CSP |
| E8 | Logging, tracing, and alerting | Partial/staging-deployed | Owner-only `/dashboard/operations` aggregates tenant-scoped failed/stalled webhooks, durable and usage dead letters, billing drift, privacy deadlines, order issues, and production failures using stable codes only. Hosted infrastructure preflight passes; strict mode intentionally fails while no external alert destination exists | Wire staging alert delivery/on-call ownership and prove alert receipt for an injected failure |
| E9 | Durable background processing | Partial/staging-worker-accepted | Privacy leases/retries/dead letters pass staging. Immediate post-commit App Events delivery and the separately authenticated daily fallback have lease expiry, attempt guards, idempotency, dead letters, and stale-subscription reconciliation. Both hosted workers completed cleanly on July 31 | Prove a real App Billing Event plus dead-letter recovery, then extend durable processing to import/reconciliation and paid-order retries where needed |
| E10 | Backup and recovery rehearsal | External/missing | Supabase is connected; no production recovery evidence | Restore drill, RPO/RTO, credential rotation, and webhook replay procedure recorded |
| E11 | Secret delivery | Partial/staging-scoped | Staging has separate Supabase, Shopify, Vercel, database, service-role, encryption, session, and cron boundaries in Infisical Staging. Production Shopify credentials remain separately synchronized | Add dedicated machine identities, independently verify public-provider token separation, and rehearse rotation |

### F. Listing, review, and launch operations

| ID | Requirement | Status | Evidence / gap | Exit evidence |
| --- | --- | --- | --- | --- |
| F1 | Production and staging domain/TLS | Implemented | `https://studio.ourcoordinates.com` remains the production origin; `https://staging-studio.ourcoordinates.com` is separately DNS/TLS-verified and used by the staging App Home, proxy, and webhooks | Complete |
| F2 | Privacy policy | Partial/deployed | `/privacy` and the editable operations/retention contract are deployed and return 200; the policy explicitly separates Shopify checkout/App Pricing from the direct catalog's Stripe processor; policy is not counsel-approved | Counsel-reviewed policy linked publicly and in listing |
| F3 | Terms, support, and deletion contact | Partial/deployed | `/terms`, `/support`, and `/data-deletion` are deployed and return 200; terms explicitly preserve Shopify checkout/App Pricing authority; the support address and emergency contact exist | Verify the monitored inbox workflow and obtain legal approval |
| F4 | Accurate App Store listing | Partial/external entry | `SHOPIFY_APP_STORE_LISTING_DRAFT.md` contains factual v1-only copy, Online Store requirement, product/setup limitations, feature bullets, and pricing safeguards. The approved plan names and three factual features per plan are saved in Shopify; the remaining listing fields and media are not complete | Enter and verify the remaining factual copy and release-candidate media in Shopify |
| F5 | Listing assets | Partial | The branded 1200×1200 app icon is uploaded and Shopify marks configuration fixed; review-ready screenshots remain | Add unique UI screenshots without browser chrome or unshipped claims |
| F6 | Reviewer instructions and screencast | Runbook complete/media pending | `SHOPIFY_REVIEWER_RUNBOOK.md` provides deterministic install-to-SVG and failure/recovery steps without committing credentials | Add secure review-store fields and capture the final release-candidate screencast |
| F7 | Accessibility/browser/mobile QA | Partial/staging-browser pass | Direct designer passes desktop Chromium and 390 × 844 mobile playback with zero console errors/warnings and no horizontal document overflow. Direct App Home recovery also passes. `SHOPIFY_BROWSER_QA.md` records the remaining release-candidate matrix | Authenticated merchant, enabled/disabled storefront, buyer-to-SVG, keyboard, screen-reader, Safari, Firefox, and Shopify mobile paths pass |
| F8 | Performance budget | Partial/automated budget pass | Theme assets are block-scoped and pass raw/gzip budgets: 8.5 KB JavaScript, 10.7 KB CSS, 8.5 KB Liquid, 8.1 KB combined gzip. Remote/inline scripts, synchronous XHR/storage, sub-44px buttons, and missing reduced-motion handling fail the gate | Capture real enabled/disabled product network and Core Web Vitals evidence on the unlocked review storefront |
| F9 | Automated pre-submission checks | Staging infrastructure pass/external pending | Deployment `dpl_G35BJUz7FbWXcjRFYSH3iBFLV8Hk` passes all 17 infrastructure checks. Strict mode passes every operational-health check and is correctly red only for missing App Pricing authority and an external alert destination. The July 31 local-code AI self-review records 31 likely passes, zero likely failures, and three review items: final factual listing comparison, App Pricing acceptance, and the complete plan-change lifecycle | Configure the two external runtime boundaries, close the three review items, pass strict preflight, and pass Shopify review-page checks without waivers |
| F10 | Controlled rollout/support readiness | Partial/staging-deployed | Owner/admin App Home has an audited tenant pause/resume switch. Paused stores reject new design sessions while the ordinary Shopify product page and cart remain usable | Prove pause/resume from authenticated App Home and storefront, then document beta cohort/on-call/rollback ownership |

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
