# Coordinate Studio

Coordinate Studio is a multi-tenant SaaS for turning meaningful locations into personalized, production-ready engraving designs. One product platform serves direct customers, engraving businesses, production operators, and in-person kiosks.

This repository contains the completed Sprint 1–5 vertical slice, the Sprint 6 Shopify storefront adapter, development-accepted Shopify Sprints 7–9, the live-accepted Sprint 10 paid-order slice, the development-accepted Sprint 11 privacy worker foundation, and the Sprint 12 submission-operations foundation: product requirements, architecture contracts, tenant-aware Prisma persistence, immutable approval and production snapshots, server-priced direct commerce, verified provider webhooks, role-gated production, safe SVG export, App Bridge session authentication, automatic merchant tenancy, selected Shopify imports, versioned render approval, a responsive product-page app block, signed app-proxy sessions, Mapbox place selection, deterministic shopper proofs, opaque Shopify cart handoff, idempotent paid-line production, mandatory privacy webhook handling, durable private exports/retention, leased Shopify App Events delivery, subscription reconciliation, refund/cancellation safety, redacted launch monitoring, and strict staging preflight.

## Start here

**Current launch status — September 15, 2026:** Coordinate Studio is Published
and Fully visible on the [Shopify App Store](https://apps.shopify.com/coordinate-studio).
Protected customer data access is approved. Start post-approval work with the
[launch objectives and first-merchant playbook](docs/launch/LAUNCH_PLAN_2026-09-15.md)
and [current launch evidence](docs/launch/shopify-launch-status.json). Older sprint
and submission records are historical; the September 4 submission manifest is
retained as the evidence snapshot used for that release.

The merchant homepage, setup guide, and saved-state onboarding checklist are **live in production as of September 16**: see the [merchant activation release, verification, and rollback record](docs/launch/MERCHANT_ACTIVATION_RELEASE_2026-09-15.md) and [first-five-merchant playbook](docs/launch/FIRST_MERCHANT_PLAYBOOK.md). The release was owner-approved and the active Shopify plan, plan refresh, products, and production queue were browser-verified. Prices and billing enforcement remain unchanged; live billing-lifecycle acceptance still precedes enabling enforcement.

1. Read [the PRD](docs/product/PRD.md).
2. Review [system architecture](docs/engineering/ARCHITECTURE.md) and [ADR 0001](docs/adr/0001-modular-monolith.md).
3. Review `.env.example` for variable names and keep actual service credentials in the project-scoped Infisical development environment.
4. Install dependencies with `npm install`.
5. Generate the Prisma client with `npm run db:generate`.
6. Start the standard Next.js development server without provider integrations using `npm run dev`, or run the credentialed process through `infisical-agent-run -- npm run dev`.

The public routes render without external credentials using an explicitly labeled preview catalog. PostgreSQL is required for saved designs and commerce. Add Mapbox for live place search, Supabase Auth for sign-in/guest claiming/staff identity, Stripe test credentials for hosted checkout, and a server-only Supabase service credential for private export storage. Manual coordinate entry remains available when Mapbox is absent; provider-backed behavior is never simulated as live.

## Shopify storefront development setup

Shopify is the first supported storefront adapter. The current implementation uses GraphQL Admin API `2026-07`, mixed-media-safe catalog normalization, selected-product imports, verified webhooks, immutable media, and Shopify-only managed installation. Shopify Sprints 7–10 deliver embedded identity, calibrated product imports, the storefront block/cart handoff, and paid-order production. Sprint 11 adds mandatory privacy handling, private exports, media purge, retention, and abuse control. Sprint 12 adds leased App Events delivery, canonical subscription reconciliation, safe `orders/cancelled`/`refunds/create` reducers, owner-only launch operations, strict staging preflight, accurate listing copy, and a reviewer runbook. Submission hardening retires manual shop entry, adds a merchant storefront pause switch, safe direct-link recovery, and enforceable theme asset budgets. A separate production-like staging environment has its own Supabase project, Vercel project/domain, Shopify app/version, two test stores, TLS-pinned database runtime, Storage buckets, cron secret, and scoped Infisical configuration. Shopify approval is confirmed; extended billing lifecycle, independent legal review, provider restore/deletion replay, and first-paying-merchant acceptance remain separately tracked business/operations work.

The approved public release provides the merchant experience inside Shopify Admin with App Bridge/session tokens and token exchange, a theme app extension, Shopify cart/checkout, immutable paid-order production jobs, Shopify App Pricing, and mandatory compliance workflows. See [the launch objectives](docs/launch/LAUNCH_PLAN_2026-09-15.md) and [current readiness matrix](docs/launch/SHOPIFY_APP_STORE_READINESS.md).

1. Create/link a Shopify development app and configure `read_products,read_orders,write_app_proxy`.
2. For the public target, copy `shopify.app.production.toml.example` to the Shopify CLI-managed configuration, replace only the non-secret client ID/origin placeholders, and deploy it through Shopify CLI. Its App URL is `https://your-app.example/shopify` and `embedded = true`.
3. Keep `shopify.app.toml.example` only when regression-testing the standalone authorization-code connector; it is not the App Store profile.
4. Store Shopify, Supabase service, database, and credential-envelope values in the project-scoped Infisical development environment. Do not paste them into chat, put them in a populated repository env file, or print them.
5. Run only the command needing those values through `infisical-agent-run -- <command>`.
6. Deploy the config-managed product/uninstall subscriptions plus the field-limited paid, cancelled, and refund subscriptions already present in the production configuration.
7. Open the installed app from Shopify Admin. App Bridge authenticates `/shopify`; the backend provisions the merchant workspace and encrypted offline connection without a manual domain field.
8. Install and reconnect only from Shopify-owned surfaces. `/dashboard/products` can manage an existing connection but contains no shop-domain or OAuth initiation field.

Imported products remain drafts until every variant passes deterministic calibration and an authorized merchant publishes it. The published app retains the accepted Shopify shopper/cart, paid-order, private-SVG, and compliance workflows. See the dated acceptance records for the scope of each test; App Store approval does not turn controlled test fixtures into paying-merchant evidence or close the remaining operational work.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the Next.js application with hot reload |
| `npm run build` | Produce the Next.js/Vercel deployment build |
| `npm run dev:worker` | Run the Vinext/Cloudflare compatibility preview |
| `npm run build:worker` | Produce the Cloudflare-compatible worker build |
| `npm run typecheck` | Check strict TypeScript |
| `npm run lint` | Run ESLint |
| `npm run check:shopify-theme` | Rebuild the theme asset and enforce storefront size/security/accessibility budgets |
| `npm test` | Run unit tests and the server-render smoke test |
| `npm run db:validate` | Validate the Prisma schema |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:migrate` | Create/apply a development migration |
| `npm run db:status` | Report migration state for the configured database |
| `npm run db:seed` | Seed one demo tenant, product, variant, area, and six templates |
| `npm run test:sprint5-production` | Run the hosted production workflow acceptance journey |
| `npm run test:sprint5-storage` | Exercise private Supabase Storage with server credentials |
| `npm run test:shopify-sprint7-db` | Verify the hosted merchant-identity table, RLS, browser-role revocation, and optional user email |
| `npm run test:shopify-sprint7-isolation` | Verify both live Shopify development-store actors resolve their own tenants and cannot read the other tenant's connection |
| `npm run test:shopify-sprint8-db` | Verify hosted starter kits, calibration-table RLS/browser-role revocation, and fail-closed imported publication |
| `npm run test:shopify-sprint9-db` | Verify hosted shopper-session RLS, browser-role revocation, Shopify bindings, and immutable approval snapshots |
| `npm run test:shopify-sprint10` | Prove paid-line idempotency, unknown/cross-store review, non-identifying projection, server-only RLS, and schema-v2 SVG export |
| `npm run accept:staging-preflight` | Verify non-production staging infrastructure and server-only operational boundaries |
| `npm run accept:staging-submission` | Fail closed on missing billing or active operational blockers before submission |
| `npm run accept:staging-workers` | Invoke both authenticated staging workers without printing their bearer secret |
| `npm run inspect:shopify-submission` | Print machine-readable pre-submission and review-completion evidence gaps |
| `npm run accept:shopify-submission-package` | Fail closed until every pre-submission evidence gate has durable proof |
| `npm run check` | Run the complete local quality gate |

Prisma migration commands prefer `DIRECT_URL`; application queries use pooled `DATABASE_URL`. Configure `SHADOW_DATABASE_URL` when generating or diffing migrations.

## Documentation map

- [Current launch objectives and first-merchant playbook](docs/launch/LAUNCH_PLAN_2026-09-15.md)
- [Merchant activation candidate and verification](docs/launch/MERCHANT_ACTIVATION_RELEASE_2026-09-15.md)
- [First-five-merchant activation playbook and tracker](docs/launch/FIRST_MERCHANT_PLAYBOOK.md)
- [Verified App Store approval and visibility](docs/launch/shopify-launch-status.json)
- [User guide and visual walkthrough](docs/product/COORDINATE_STUDIO_USER_GUIDE.md)
- [Product Requirements Document](docs/product/PRD.md)
- [System architecture](docs/engineering/ARCHITECTURE.md)
- [Repository structure](docs/engineering/REPOSITORY_STRUCTURE.md)
- [Database design](docs/engineering/DATABASE.md)
- [Route map](docs/engineering/ROUTES.md)
- [Component inventory](docs/engineering/COMPONENTS.md)
- [API boundaries](docs/engineering/API_BOUNDARIES.md)
- [Sprint roadmap](docs/product/SPRINTS.md)
- [Sprint 2 delivery record](docs/product/SPRINT_2_DELIVERY.md)
- [Sprint 3 delivery record](docs/product/SPRINT_3_DELIVERY.md)
- [Sprint 4 delivery record](docs/product/SPRINT_4_DELIVERY.md)
- [Sprint 5 delivery record](docs/product/SPRINT_5_DELIVERY.md)
- [Shopify Sprint 7 delivery record](docs/product/SHOPIFY_SPRINT_7_DELIVERY.md)
- [Shopify Sprint 8 delivery record](docs/product/SHOPIFY_SPRINT_8_DELIVERY.md)
- [Shopify Sprint 9 delivery record](docs/product/SHOPIFY_SPRINT_9_DELIVERY.md)
- [Shopify Sprint 10 delivery record](docs/product/SHOPIFY_SPRINT_10_DELIVERY.md)
- [Privacy operations and retention contract](docs/legal/PRIVACY_OPERATIONS.md)
- [Merchant data processing terms draft](docs/legal/MERCHANT_DATA_PROCESSING_TERMS_DRAFT.md)
- [Supabase environment record](docs/engineering/SUPABASE.md)
- [Shopify integration runbook](docs/engineering/SHOPIFY.md)
- [Shopify App Store production plan](docs/launch/SHOPIFY_APP_STORE_PRODUCTION_PLAN.md)
- [Shopify App Store readiness matrix](docs/launch/SHOPIFY_APP_STORE_READINESS.md)
- [Shopify external launch handoff — July 29, 2026](docs/launch/SHOPIFY_EXTERNAL_LAUNCH_HANDOFF_2026-07-29.md)
- [ADR 0002: Shopify public app architecture](docs/adr/0002-shopify-public-app-architecture.md)
- [Architecture decisions](docs/adr/0001-modular-monolith.md)

## Sprint 5 status

Completed:

- Verified-payment promotion into one production job per paid order item
- Server-validated Supabase staff identity, active tenant membership, and role capabilities
- Tenant-scoped queues, order review, explicit job transitions, timing, and optimistic versions
- SVG generation from the immutable approved order snapshot only
- Private, immutable, checksummed Supabase Storage exports and audited downloads
- Required spelling, placement, and finish quality control before completion
- Hosted migration/seed, real database production journey, real private-Storage smoke test, and browser checks

Intentionally deferred:

- Opening the latest owner magic link to complete the first live authenticated dashboard session
- Live Stripe, Mapbox, and hosted-deployment acceptance with controlled accounts
- Durable background exports, transactional email, tax/shipping expansion, refunds, and kiosk timeout control
- Tenant administration, staff invitations, subscriptions, and feature entitlements

See [Sprint 6](docs/product/SPRINTS.md) for tenant administration and SaaS billing.
