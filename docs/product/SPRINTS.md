# Iterative delivery plan

Each sprint ends with a deployable increment, acceptance evidence, updated contracts, and no known release-blocking tenant/security regression.

## Sprint 1 — Product and production foundation (complete)

Outcome: editable PRD/architecture/contracts, working Next.js scaffold, visual route shells, strict TypeScript, Prisma schema/seed, provider boundaries, coordinate/SVG domain baselines, and quality scripts.

Exit criteria:

- Required documents and routes exist and agree.
- Prisma schema validates and client generates.
- Public UI renders without credentials.
- Unit, type, lint, and production build checks pass.
- Provider placeholders are explicitly labeled rather than faked.

## Sprint 2 — Catalog and location vertical slice (complete)

Outcome: one real tenant/product/variant/area in PostgreSQL; public catalog; Mapbox search/map pin/manual coordinates; six coordinate formats; guest project persistence.

Acceptance evidence: a guest can select the seeded bar pendant, resolve or manually enter a place, drag/nudge the pin, choose any of six formats, save, refresh, and resume the stored draft. The API flow proves one opaque guest session can own multiple projects; a different session receives 404; an injected tenant ID is ignored; and an outdated `expectedVersion` receives 409.

## Sprint 3 — Designer, templates, approval, and identity (complete)

Outcome: six data-backed templates, constrained personalization, a responsive Konva proof, server-recomputed safe-area geometry, immutable approval snapshots, save/duplicate/archive, and Supabase identity/explicit guest claiming.

Acceptance evidence: the PostgreSQL API journey saves a safe version, blocks incomplete confirmation, freezes the approved version, prevents later edits, duplicates into a separate editable project, reports overflow, rejects unsafe approval, rejects unauthenticated claiming, archives by optimistic version, and denies cross-session reads. The Supabase magic-link and claim boundary are implemented; a live sign-in/claim round trip remains an environment acceptance check because no production Supabase credentials are committed.

## Sprint 4 — Cart, Stripe, and order creation (complete)

Outcome: server-priced cart, Stripe test Checkout, signed webhook reducer, immutable order snapshots, guest/account confirmations.

Acceptance: duplicate/reordered Stripe test events produce one paid order and correct payment state; price tampering fails; failed checkout keeps the cart recoverable.

Acceptance evidence: the real PostgreSQL/API journey rejects client price and tenant injection, accepts only approved snapshots, detects stale cart writes, locks a cart during checkout, reuses one provider session for an idempotency key, verifies signed events, rejects amount mismatch without fulfilling, deduplicates provider events, prevents a late failure from regressing success, restricts confirmation to the owner, and restores the cart after a definite provider failure.

## Sprint 5 — Operator production workflow (complete)

Outcome: role-gated dashboard/order queue, job state machine, approved-snapshot SVG generation, private storage, version/checksum, QC, timing, audit log.

Acceptance: an operator can produce one paid item end-to-end; invalid transitions/concurrent writes fail; malicious SVG/text corpus cannot introduce executable content.

Acceptance evidence: the hosted-database journey proves duplicate-safe paid-item promotion, cross-tenant denial, stale/invalid transition rejection, operator assignment, time recording, QC pass/fail rules, terminal order completion, export idempotency, and audit history. The private Supabase Storage smoke test proves immutable SVG upload/download and byte equality. Unit tests reject scripts, handlers, remote references, filters, foreign objects, malformed snapshots, and unsafe geometry. Unauthenticated production APIs fail closed.

## Sprint 6 — Tenant administration, Shopify, and SaaS billing (in progress)

Outcome: product/template/location/staff settings, brand configuration, subscription plans, feature flags, invitations, catalog publishing, and the first connected-storefront adapter for explicit product import with immutable source imagery and approved per-variant render profiles.

Acceptance: owner configures a new tenant without code; designer/operator permissions are proven by matrix tests; subscription state gates only entitled features; selected storefront imports are idempotent and tenant-scoped; unselected products remain untouched; catalog, designer, approval, and order snapshots use the same approved source-asset and render-profile versions.

Delivered Shopify development foundation: signed standalone connection/callback/reconnect routes, GraphQL catalog browsing, selected draft imports, immutable media mirroring, expiring-token refresh, verified/deduplicated product webhooks, the protected owner catalog interface, public-catalog render gating, and immutable asset/profile identifiers in approval/order snapshots. This is not the public App Store install architecture. Remaining Sprint 6 work includes self-service tenant creation/selection, render calibration/approval administration, catalog publication controls, broader tenant settings, and invitations.

## Shopify Sprint 7 — Embedded install and tenancy (complete)

Outcome: public-distribution app configuration, embedded App Bridge shell, session-token verification, token exchange, immediate Shopify authentication, automatic tenant/owner provisioning, and reinstall/uninstall recovery.

Acceptance: a new development-store merchant installs from Shopify, sees no protected Coordinate Studio data before authentication, reaches the correct tenant without manual domain entry, survives uninstall/reinstall without reviving revoked credentials, and cannot cross into a second shop.

Status: development acceptance is complete. `/shopify`, the first-script CDN App Bridge boundary, strict session-token verifier, expiring offline token exchange, automatic merchant identity/tenant/membership provisioning, embedded request actor resolver, CSP framing policy, linked Shopify CLI configuration, migration, and regression tests are delivered. Shopify processed the corrected uninstall webhook, cleared revoked credential state, and reinstall recovered the same tenant with a fresh minimum-scope credential. Two live development stores resolve distinct tenants, and production actor/repository checks deny cross-store reads. Stable staging, clean/incognito cookie-restricted repetition, and preferably a second real Shopify staff user remain pre-production hardening, not Sprint 7 implementation work.

## Shopify Sprint 8 — Product calibration and publication

Outcome: imported-variant geometry, safe margins, template mapping, immutable overlay calibration, versioned approval, provider-change review, and explicit publication controls.

Acceptance: no imported variant can appear in the Shopify personalization block until every server-side geometry/render/template gate passes; Shopify image changes never silently replace the approved preview.

Status: complete and development-accepted. The embedded and dashboard calibration studios, dual Shopify/Supabase staff authorization, starter materials/templates, variant geometry and safe margins, immutable-asset registration, optimistic writes, versioned approval, readiness reducer, and publish/unpublish controls are delivered. A live mixed-media Shopify catalog loads, both merchant tenants pass hosted RLS/starter-kit/publication smoke checks, and the exact immutable asset → calibration → approve → publish → unpublish flow passes in Shopify Admin. The development sample was returned to draft after acceptance while its approved profile remained intact.

## Shopify Sprint 9 — Theme extension, shopper design, and cart

Outcome: responsive theme app extension, merchant activation deep link, shop/product-bound public design session, approved preview, and opaque design handoff to the real Shopify cart.

Acceptance: supported desktop/mobile browsers complete selected product → approved design → correct Shopify variant/cart without theme edits, price authority leakage, raw sensitive analytics, or a broken ordinary product page when the service is unavailable.

Status: complete and development-accepted. Patched Shopify app version `coordinate-studio-sprint-9-1`, the development migration, merchant app-proxy authorization, exact-render desktop/mobile preview, Mapbox and manual location selection, production-safe preview, explicit approval, schema-v2 immutable place/provider snapshot, real-variant Ajax cart handoff, hidden private-property behavior, ordinary Add to cart fallback during an application outage, and test-product cleanup pass live. Hosted evidence records three correctly bound approvals, including one Mapbox snapshot-v2 record whose provider ID, address, label, and coordinates match its searchable project fields.

## Shopify Sprint 10 — Paid orders and production

Outcome: minimal `read_orders` scope, protected-customer-data level 1 request, verified/deduplicated paid-order reducer, immutable Shopify order-line snapshot, and idempotent production jobs/exports.

Acceptance: duplicate/reordered `orders/paid` events create one job per personalized line; wrong-shop or unknown design references create no output and appear in a review queue.

Status: live-accepted on the Partner-owned production app and dedicated review store. The configuration requests only `read_products`, `read_orders`, and `write_app_proxy`, limits `orders/paid` to a top-level production field allowlist, and stores no buyer name, email, phone, or address. A verified shop resolves the tenant, and the reducer freezes the exact approved schema-v2 design/media/render binding into `OrderItem.designSnapshot`. The hosted two-store flow proves replay and cross-shop behavior; the real Shopify test checkout produced one successful signed delivery, one immutable item, exactly one queued job, and zero review issues. The embedded private SVG/QC workflow is now deployed and contract-tested; its real paid-job closeout remains release evidence. The protected-data questionnaire is 9/9 complete without Level 2 fields, while Shopify approval remains a later compliance launch gate.

## Shopify Sprint 11 — Billing, compliance, and hardening

Outcome: Shopify App Pricing and entitlements, usage ledger, compliance webhooks/retention, rate limits, CSP, durable jobs, observability, backups, incident response, and accessibility/performance validation.

Acceptance: plan lifecycle and privacy events pass on staging; recovery is rehearsed; alerts and rollback work; no secret values enter logs or source control.

Status: in progress. The Development compliance foundation now includes mandatory
TOML subscriptions, verified/deduplicated webhook handling, hashed
`PrivacyRequest` evidence, owner-only queue/resolution boundaries, immediate
credential and merchant-identity redaction, public legal/support routes, and an
editable retention/DPA package. Durable export/media/retention jobs and the
first PostgreSQL-backed Shopify abuse-control layer pass Development
acceptance. Non-Development billing/lifecycle acceptance, staging privacy-event
and rate-limit acceptance, backup/recovery evidence, monitoring, and legal
approval remain.

## Shopify Sprint 12 — App Store submission and controlled launch

Outcome: production domain, legal/support pages, accurate listing, assets, screencast, reviewer store/instructions, automated checks, full acceptance suite, and monitored cohort rollout.

Acceptance: a Shopify reviewer can install, configure, personalize, purchase, and generate the production file without staff intervention or unshipped claims.

The detailed sequence, estimates, and release gates are in `docs/launch/SHOPIFY_APP_STORE_PRODUCTION_PLAN.md` and `docs/launch/SHOPIFY_APP_STORE_READINESS.md`.

## Shopify approval — September 15, 2026

The September 15 approval closes Shopify review: the app is Published, Fully
visible, and approved for its requested protected customer data access. See the
[current launch plan](../launch/LAUNCH_PLAN_2026-09-15.md) for the next delivery
sequence before the deferred kiosk work.

## Next launch sprint — Merchant activation and revenue verification

Outcome: verify production billing enforcement and remaining lifecycle behavior;
provide a merchant-focused website with an Install on Shopify path, accurate
pricing, and setup progress based on saved state; activate the first five
independent merchant stores through a guided first-product workflow.

Acceptance: ineligible accounts are denied publish/export while valid plans
work; one eligible export results in one billable event; a new merchant reaches
installation in one click and completes a calibrated product through a reviewed
SVG; activation, trial-to-paid conversion, and support time have explicit
measurement definitions. Merchant counts are targets, not completed work.

## Deferred after Shopify launch — Kiosk pilot

Outcome: provisioned device, touch-first workflow, active-session cart, ready-time estimate, pickup contact, timeout/reset, and QR phone handoff.

Acceptance: a market customer completes the path; timeout removes personal state; manually entered admin URLs stay unauthorized; handoff token expires and is single-use.

## Candidate later milestones

- AI Design Director using strict structured recommendations
- Additional product shapes and path conversion with licensed fonts
- Shipping labels and customer notifications
- Conversion/production analytics
- Template marketplace and partner API
- Machine-specific export adapters where official integrations exist
