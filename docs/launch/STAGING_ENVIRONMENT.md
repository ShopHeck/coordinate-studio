# Coordinate Studio staging environment

**Implemented:** July 31, 2026
**Last acceptance:** August 12, 2026
**Purpose:** Production-like acceptance using synthetic data only

## Environment inventory

| Boundary | Staging resource |
| --- | --- |
| Canonical origin | `https://staging-studio.ourcoordinates.com` |
| Vercel project | `shophecks-projects/coordinate-studio-staging` |
| Supabase project | `Coordinate Studio Staging` (`cvfigwholxcaspzuyagn`) |
| Supabase region/database | `us-east-2`, PostgreSQL 17, SSL enforced |
| Shopify app | `Coordinate Studio Staging` (`403502268417`) |
| Shopify version | `coordinate-studio-staging-responsive-rc` (`1086120198145`) |
| Primary staging store | `coordinate-studio-dev.myshopify.com` |
| Isolation store | `coordinate-studio-isolation.myshopify.com` |
| Secret scope | Infisical project `fda0e443-f062-4953-8a42-f5c1aa20309c`, environment `staging` |
| Billing mode | `observe`; App Pricing/App Events configured, public billable-event acceptance pending |

Production remains on `https://studio.ourcoordinates.com` and the separately identified public Shopify app. Never point the staging Shopify client ID at the production origin or copy a staging service-role, encryption, session, cron, or Shopify secret into production.

## Promotion-safe workflow

1. Put staging-only credentials in Infisical Staging. Never use populated env files.
2. Run secret-bearing commands only with `infisical-agent-run --env staging -- <command>`.
3. Apply reviewed Prisma migrations to staging and confirm `prisma migrate status` before deploying application code. A staging Vercel environment can do this on each deploy by setting `MIGRATE_ON_BUILD=1` (see `docs/engineering/DATABASE.md` → "Applying migrations on deploy"); production deployments always do.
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
- Final staging deployment `dpl_AE8CkdtUj513AgHQMCbjDsFwprUX` carries the
  replacement staging Shopify secret and authenticated operations-alert
  settings. The primary staging store was uninstalled/reinstalled from
  Shopify's developer dashboard, embedded loading and infrastructure checks
  passed, the superseded secret was revoked, and the temporary overlap was
  removed from both Infisical and Vercel.
- The independent Cloudflare alert receiver accepted and acknowledged the final
  post-rotation aggregate-only test event. After Shopify restored meter
  creation, the stale diagnostic event was audit-voided and every strict
  automated staging runtime check passes.
- Desktop and 390 × 844 mobile playback of `/design/new` renders the complete location workflow with zero console errors/warnings; the mobile document has no horizontal overflow.
- The complete source regression gate passes: type checking, lint, Prisma
  validation, production builds, 49 test files / 171 tests, and 18
  rendered/security contracts.
- August 11 deployment `dpl_4eHnpTPi1qUSs6BkJjZo8itUDKjb` fixes the official
  Shopify CLI privacy-sample placeholder without weakening arbitrary shop-domain
  mismatch checks. All three official compliance samples returned HTTP 200 in
  hosted Vercel logs. The database-backed privacy flow, authenticated workers,
  and all 31 strict runtime checks pass.
- Final August 11 candidate deployment `dpl_Ck6Wc6Hm7wqWdCz5URE4unfXQ2Bx`
  removes the build-time Google Fonts fetch, is Ready and aliased to the
  canonical staging domain. Both authenticated workers and all 31 strict
  runtime checks pass against that exact deployment. Five official CLI sample
  requests covering the three privacy topics all returned HTTP 200 in its
  hosted logs.
- Deployment `dpl_G35BJUz7FbWXcjRFYSH3iBFLV8Hk` passes all 17 infrastructure checks. Strict submission mode passes every health and queue check and remains red only for the intentionally external App Pricing and operations-alert boundaries.
- The July 31 local-code Shopify self-review records 31 likely passes, zero likely failures, and three human/external review items; it does not replace Shopify's automated or human review.
- Deployment `dpl_Cy8CQYkfD13E31Gd54o2X1dUmVvZ`, promoted from preview `dpl_DEsbSLVdXc5puMZmtmaWXawEWg2U`, is live on the permanent staging origin. The expanded infrastructure preflight passes 22 checks, including `/faq`, `/shopify-setup`, `/changelog`, `/robots.txt`, and `/sitemap.xml` in addition to the existing health, isolation, provider, and worker boundaries.
- The primary staging store now contains one rights-safe synthetic `Personalized Cuff Bracelet` fixture with a Shopify-hosted source image, a $49.00 Shopify-owned price, and untracked development inventory so the review flow remains purchasable.
- The staging app imported that exact Shopify image into an immutable render, assigned stainless steel and a 40 mm × 15 mm engraving area with 1 mm safe margins, enabled three shipped templates, approved the render, and published the product. Browser playback confirmed the Shopify product page and engraving preview use the same image.
- A synthetic public-landmark design using `40.689249, -74.0445` passed safe-area preview and explicit three-part buyer approval. The exact variant entered the real Shopify cart with only the non-sensitive `Personalization: Coordinate design approved` property; Shopify remained authoritative for the $49.00 price and checkout.
- The August 11 submission-package upgrade adds a schema-validated evidence
  manifest and fail-closed inspection command. The refreshed full source gate
  passes 49 test files / 171 tests plus 18 rendered/security contracts, and the
  authenticated staging submission preflight still passes all 31 runtime checks.
- On August 12, Shopify staging version
  `coordinate-studio-staging-responsive-rc` (`1086120198145`) released the
  container-responsive product personalizer after the review-store storefront
  exposed a narrow-column overflow. The extension preserves the imported
  render's declared image fit, removes the fixed 320 px control track, and
  remains inside all theme asset budgets. The full source gate and all 31
  authenticated staging submission checks pass. Production promotion remains
  intentionally gated on visual replay of this exact candidate.
- Real test orders #1001–#1003 now prove the paid-order and lifecycle boundary:
  #1002 arrived automatically through signed `orders/paid` with one immutable
  item, one job, and no buyer fields; #1001 completed private SVG/QC/production;
  queued, active, and completed refund outcomes all preserved the intended job
  history. Deployment `dpl_75mD3YBnHWzobNP3os1zkom5KSjF` exposes the refund
  note directly to embedded operators.

## Remaining staging gates

- The approved public-app Starter/Studio/Scale recurring plans and exact
  `production_ready_export` meter exist, and hosted feature copy matches v1.
  Restore Partner Active Subscription authority, then finish cancellation,
  frozen/past-due, allowance-denial/recovery, and successful App Billing Event
  validation in `observe`. The separate staging app remains the
  application/worker/isolation rehearsal and is not public pricing authority.
- Retain genuine compliance delivery references when Shopify later sends them.
  Pre-submission endpoint acceptance now combines the active config/common-error
  pass with HTTP 200 for all three official CLI samples; the CLI sample alone
  does not test subscriptions.
- The buyer-to-SVG and queued/active/completed refund rehearsals now pass. Keep
  the App Billing Event verification separate: HTTP 202 remains transport-only,
  and `PERIOD_CLOSED` is not billable acceptance.
- Add edge firewall rules, hosted load/failure tests, a production-scoped alert
  receiver, and a real provider restore rehearsal. The staging alert boundary
  and strict runtime preflight pass; provider recovery and production operations
  configuration remain external gates.
- Replace or independently verify any shared public provider token before declaring the no-shared-credentials gate complete.
