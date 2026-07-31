# Coordinate Studio staging environment

**Implemented:** July 31, 2026
**Purpose:** Production-like acceptance using synthetic data only

## Environment inventory

| Boundary | Staging resource |
| --- | --- |
| Canonical origin | `https://staging-studio.ourcoordinates.com` |
| Vercel project | `shophecks-projects/coordinate-studio-staging` |
| Supabase project | `Coordinate Studio Staging` (`cvfigwholxcaspzuyagn`) |
| Supabase region/database | `us-east-2`, PostgreSQL 17, SSL enforced |
| Shopify app | `Coordinate Studio Staging` (`403502268417`) |
| Shopify version | `staging-submission-hardening-2026-07-31` (`1072000958465`) |
| Primary staging store | `coordinate-studio-dev.myshopify.com` |
| Isolation store | `coordinate-studio-isolation.myshopify.com` |
| Secret scope | Infisical project `fda0e443-f062-4953-8a42-f5c1aa20309c`, environment `staging` |
| Billing mode | `observe`; Partner/App Pricing authority not yet configured |

Production remains on `https://studio.ourcoordinates.com` and the separately identified public Shopify app. Never point the staging Shopify client ID at the production origin or copy a staging service-role, encryption, session, cron, or Shopify secret into production.

## Promotion-safe workflow

1. Put staging-only credentials in Infisical Staging. Never use populated env files.
2. Run secret-bearing commands only with `infisical-agent-run --env staging -- <command>`.
3. Apply reviewed Prisma migrations to staging and confirm `prisma migrate status` before deploying application code.
4. Push `supabase/config.toml` only with an explicit `--project-ref cvfigwholxcaspzuyagn` argument.
5. Deploy the web application to the `coordinate-studio-staging` Vercel project.
6. Release Shopify configuration with `shopify.app.staging.toml`; the default `shopify.app.toml` is also fail-safe pointed at staging, while `shopify.app.production.toml` remains the explicit production configuration.
7. Prove both staging stores resolve different server-derived tenants and that neither can read or mutate the other store's records.
8. Run Storage, privacy-worker, rate-limit, install/reinstall, product, theme, cart, paid-order, and compliance acceptance. Store no real customer data in staging.
9. Record remaining external gates. Passing staging does not authorize a production deploy or Shopify submission.

## Accepted on July 31

- Domain DNS and TLS verified by Vercel; `/api/health` reports database, Supabase, Storage, privacy worker, Mapbox, and Shopify ready.
- All 16 migrations and the repeatable seed pass against the isolated staging database.
- The Prisma runtime validates the Supabase certificate chain with the pinned public Supabase Root 2021 CA.
- Production-export and privacy-artifact private Storage smokes pass, including byte comparison and cleanup.
- Privacy worker database/Storage tests pass; unauthenticated hosted execution returns `401` and the staging cron credential returns `200`.
- Atomic request-limit, RLS, and browser-role revocation database checks pass.
- `Coordinate Studio Dev` and `Coordinate Studio Isolation` both bootstrap successfully with distinct workspaces, current minimum scopes, and staging-only encrypted connections.
- The Sprint 12 web release passes the hosted infrastructure preflight. Both authenticated workers run from the staging secret scope; the privacy worker completed queued work without failure and the billing fallback completed with App Events configured and no pending usage failures.
- Shopify released `staging-submission-2026-07-31` with the field-limited `orders/cancelled` and `refunds/create` lifecycle subscriptions.
- Submission hardening deployment `dpl_BTcVGA6YYGnL37yoKqqHv19HQY7E` retires manual shop entry, adds clean direct-link recovery, and exposes an audited storefront pause/resume control. Abuse-control deployment `dpl_FeH5NfPEe1PezmvtqM2aXkdAFPvY` adds fail-closed direct design, location, and private-download limits. Commerce-authority deployment `dpl_G35BJUz7FbWXcjRFYSH3iBFLV8Hk` explicitly restricts Stripe to persisted direct orders while preserving Shopify Ajax cart, checkout, and App Pricing authority. Shopify version `staging-submission-hardening-2026-07-31` carries the matching theme asset.
- Browser playback of the direct App Home URL presents an honest “Open from Shopify Admin” recovery state without loading App Bridge and records zero console errors or warnings.
- Desktop and 390 × 844 mobile playback of `/design/new` renders the complete location workflow with zero console errors/warnings; the mobile document has no horizontal overflow.
- The complete source regression gate passes: type checking, lint, Prisma validation, production builds, 113 unit/integration tests, and 15 rendered-route tests.
- Deployment `dpl_G35BJUz7FbWXcjRFYSH3iBFLV8Hk` passes all 17 infrastructure checks. Strict submission mode passes every health and queue check and remains red only for the intentionally external App Pricing and operations-alert boundaries.
- The July 31 local-code Shopify self-review records 31 likely passes, zero likely failures, and three human/external review items; it does not replace Shopify's automated or human review.

## Remaining staging gates

- The approved public-app Starter/Studio/Scale recurring plans now exist. Resolve Shopify's `production_ready_export` meter-creation error, configure the graduated usage tiers, promote the exact public mappings, then run the public app's organization-owned development-store contracts through decline, upgrade, downgrade, cancellation, recovery, reinstall, and App Billing Event log validation in `observe`. The separate staging app remains the application/worker/isolation rehearsal and must not be misrepresented as a public App Pricing authority.
- Trigger and verify real Shopify mandatory compliance deliveries and inspect Shopify/Vercel delivery logs.
- Complete a full selected-product import, physical calibration, theme-block, location, approval, cart, paid-order, immutable-job, and SVG round trip with synthetic staging fixtures.
- Rehearse the new cancellation/refund subscriptions and prove active/completed production history is preserved.
- Add edge firewall rules, hosted load/failure tests, external alert delivery, and a restore rehearsal. The owner operations console and strict dead-letter/stale-event gate are deployed; strict submission preflight deliberately remains red until the external alert destination and App Pricing authority exist.
- Replace or independently verify any shared public provider token before declaring the no-shared-credentials gate complete.
