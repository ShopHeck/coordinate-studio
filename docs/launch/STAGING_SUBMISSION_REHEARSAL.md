# Staging submission rehearsal

**Environment:** `https://staging-studio.ourcoordinates.com`

**Data rule:** Synthetic products, locations, orders, and identities only

**Authority rule:** Passing this rehearsal does not deploy or authorize production

## Automated gates

Run secret-bearing commands only through the staging Infisical scope:

```bash
infisical-agent-run --env staging -- npm run accept:staging-preflight
```

This infrastructure mode verifies the canonical staging origin, public legal
routes, anonymous worker denial, required provider configuration, two-store
tenant fixtures, and RLS/revocation on operational tables.

After the public app's App Pricing plans, Partner API authority, and the
`production_ready_export` meter pass no-charge acceptance on an
organization-owned development store, run the staging worker and strict gates:

```bash
infisical-agent-run --env staging -- npm run accept:staging-workers
infisical-agent-run --env staging -- npm run accept:staging-submission
```

The separate staging app rehearses application, database, worker, webhook, and
tenant-isolation behavior; Shopify's Partner API `activeSubscription` query is
public-app-only, so the public app lifecycle evidence remains a separate
submission gate. The first command invokes both authenticated workers without printing their
bearer credential. The strict submission command fails on missing App Pricing,
recent failed/stalled webhooks, durable or billing dead letters, stale usage,
subscription synchronization errors, or overdue privacy work.
Strict mode also requires a staging-only aggregate alert destination so an
injected worker failure can be observed outside the application.

After the destination is configured in the staging secret scope, send a safe,
PII-free acceptance event and verify its external receipt:

```bash
infisical-agent-run --env staging -- npm run accept:staging-alert
```

Exercise the two credential-free public storefront limits without logging or
sending any credential:

```bash
infisical-agent-run --env staging -- npm run accept:staging-rate-limits
```

The bounded harness tolerates one fixed-window rollover, requires a real `429`,
and verifies `Retry-After` plus the configured `x-ratelimit-limit: 30` response.

## Live Shopify rehearsal order

Use the primary staging store for the merchant/buyer flow and the isolation
store only for cross-tenant denial. Record Shopify log URLs or screenshots in
the release evidence system; do not commit merchant credentials or webhook
bodies.

1. Install or reinstall `Coordinate Studio Staging` from a Shopify-owned surface.
2. Confirm App Home loads without an external sign-in or shop-domain field.
3. Select the no-charge staging plan and confirm the configured welcome link.
4. Import one synthetic physical product with at least one image and variant.
5. Configure material, millimeter engraving area, safe margin, template, and overlay.
6. Approve the exact render profile, publish it, and activate the theme app block.
7. On desktop and mobile storefronts, choose a synthetic location, personalize,
   approve, and add the exact Shopify variant to cart.
8. Complete a Shopify test checkout and verify one signed `orders/paid` delivery.
9. Confirm one immutable item, one queued production job, and no copied buyer
   identity/address fields in Coordinate Studio.
10. Generate the SVG, verify its checksum/private download, and confirm one
    `production_ready_export` event becomes `DELIVERED` internally.
11. In Shopify Dev Dashboard logs, confirm the App Billing Event is billable and
    associated with the correct meter. A `202` response alone is not acceptance.
12. Refund the personalized line. Confirm unstarted work is cancelled, active or
    completed work is preserved with an operator warning, and a late paid replay
    does not recreate production.
13. Trigger `customers/data_request`, `customers/redact`, and `shop/redact`
    through Shopify-supported delivery paths. Confirm real delivery logs,
    deduplication, export/purge jobs, credential redaction, and private evidence.
14. Reinstall and prove the isolation store cannot read or mutate the primary
    store workspace.

## Billing lifecycle matrix

| Scenario | Required evidence |
| --- | --- |
| First plan | Shopify-hosted selection; canonical Partner API projection; embedded plan label |
| Decline/denial | No paid entitlement; clear recovery path; no reinstall required |
| Upgrade | New limits apply only after canonical synchronization |
| Downgrade | Pending update and effective date shown; existing immutable records preserved |
| Cancel at cycle end | Access remains until Shopify reports the effective change |
| Frozen/past due | Synchronizer removes paid authorization; operator state remains readable |
| Reinstall | Fresh installation authority; current Shopify contract is resynchronized |
| Usage event | Internal idempotent ledger, Shopify `202`, then billable Dev Dashboard log |

## Evidence record

Complete this table for the release candidate. Links belong in the private
release record, not source control when they reveal account or customer data.

| Gate | Date | Tester | Result | Private evidence reference |
| --- | --- | --- | --- | --- |
| Infrastructure preflight | 2026-08-01 | Automated staging harness | Pass | Permanent staging deployment `dpl_AE8CkdtUj513AgHQMCbjDsFwprUX`; all infrastructure checks pass after the staging Shopify secret rotation, reinstall, revocation, and overlap removal |
| Strict submission preflight | 2026-08-01 | Automated staging harness | Expected billing block | 30 of 31 runtime checks pass. External alert delivery now passes; the only red check is one stale usage event that cannot be delivered while Shopify's `production_ready_export` meter is unavailable |
| Shopify local-code AI self-review | 2026-07-31 | Shopify review skill | Conditional pass | 31 likely passes, zero likely failures, three review items: factual listing comparison, App Pricing acceptance, and full plan-change lifecycle |
| Authenticated privacy/billing workers | 2026-07-31 | Automated staging harness | Pass | Aggregate command result; no secret or customer fields |
| Embedded Orders & production | 2026-08-01 | Browser playback + automated contracts | Pass | Real paid order #1001 moved through ready, private SVG generation/download, engraving, three-part QC, and completion. Deployment `dpl_75mD3YBnHWzobNP3os1zkom5KSjF` also exposes server-controlled refund warnings directly in the embedded production card |
| Protected-data questionnaire | 2026-08-01 | Partner dashboard | Details complete/draft | 9 of 9 truthful questions saved; Level 2 identifying fields remain unrequested; approval occurs only with Shopify submission/review |
| Staging workers rerun | 2026-08-01 | Automated staging harness | Pass | Privacy scheduler and worker completed cleanly; App Events configured; no usage, privacy, billing, or subscription failures/dead letters |
| Strict submission preflight rerun | 2026-08-01 | Automated staging harness | Expected billing block | 30 of 31 runtime checks pass; alert configuration, delivery, and acknowledgement pass. The stale usage event and five evidence packages plus Shopify's in-review protected-data approval remain |
| External alert delivery | 2026-08-11 | Automated staging harness + Cloudflare D1 | Pass | Environment-bound Worker version `c9cf6c9b-42c5-4216-a5d3-dde6c7ee050c` accepted aggregate-only receipt `53e20064-97e4-4590-853c-f241d62bcceb`; the receiver now rejects cross-environment envelopes and retains no buyer or provider payload |
| Install/reinstall | 2026-08-01 | Shopify Admin + automated staging harness | Pass | Rotated staging secret, uninstalled/reinstalled the primary staging store from Shopify's developer dashboard, loaded the embedded app, passed infrastructure preflight, revoked the old secret, removed the overlap, redeployed, and reverified embedded loading |
| Billing lifecycle | 2026-08-03 | Shopify-hosted public plans + embedded App Home | Partial pass | Declining Scale preserved Studio; approving Scale upgraded; approving Starter downgraded; approving Studio and selecting **Refresh verified plan** restored Studio and 300 exports. Cycle-end cancellation, canceled/frozen/past-due, allowance denial/recovery, and meter usage remain. |
| Buyer-to-SVG vertical slice | 2026-08-01 | Browser playback + staging database projection | Pass | #1002 completed Shopify test checkout and arrived through an automatic signed `orders/paid` delivery with one immutable item, one queued job, zero copied buyer fields, and no recovery command. #1001 separately completed private SVG/QC/production closeout |
| Final review bracelet replay | 2026-08-12 | Password-protected review storefront + production App Home + database inspection | Pass | Public Statue of Liberty coordinates and a synthetic date completed the responsive bracelet designer, Shopify test checkout, one tenant-bound paid-event recovery, one immutable item/job/file, checksum-verified safe SVG, QC, and completion. Buyer name, email, and shipping address are absent from Coordinate Studio. |
| Production operations acceptance | 2026-08-12 | Permanent production domain + Vercel workers + isolated Cloudflare Worker/D1 | Pass | All 22 preflight checks pass. Privacy processed 8 jobs with zero failures/dead letters; billing synchronized 3 subscriptions with zero errors; the production-only receiver accepted and acknowledged one aggregate-only warning. |
| Protected review access | 2026-08-12 | Shopify protected testing field + clean storefront session | Pass | The rotated credential, exact review product, public test location, checkout path, and operator steps are stored only in Shopify's protected field and passed a clean unlock. |
| Support/privacy inbox routing | 2026-08-12 | Gmail provider filters + synthetic controlled messages + owner acknowledgment | Pass | Subject-only support, privacy, security, production, and billing filters are active; Shopify-domain mail bypasses spam; synthetic messages reached their expected labels; a safe monitored reply was sent; and the owner confirmed a separately acknowledged backup on-call path. Private mailbox evidence is retained without committing the backup person's details. |
| Refund/cancellation safety | 2026-08-01 | Shopify Admin playback + staging database projection | Pass | #1002 queued work became cancelled with a warning; #1003 active engraving remained active with a visible operator warning; #1001 completed work remained completed with a warning. All three refund webhooks processed without failure |
| Compliance endpoint delivery | 2026-08-11 | Shopify CLI 4.6.1 + Vercel logs + database flow | Pass | The initial official samples exposed the literal `{shop}.myshopify.com` payload placeholder. The boundary now substitutes only that exact value from the HMAC-verified header, preserves arbitrary mismatch denial, and five final-candidate deliveries covering all three official topics return HTTP 200 on deployment `dpl_Ck6Wc6Hm7wqWdCz5URE4unfXQ2Bx`. The active app/common-error pass separately proves config; Shopify documents that CLI samples do not test subscriptions. |
| Dead-letter recovery | 2026-08-11 | Automated contracts + authenticated staging workers | Code/queue pass | Privacy and billing retry/dead-letter reducers pass automated coverage; hosted workers report zero failures and zero dead letters, and strict preflight reports no stalled events. A live provider billing failure remains intentionally in `observe` until billing authority is restored. |
| Backup restore/deletion replay | 2026-08-01 | Local isolated PostgreSQL 17 rehearsal | Technical pass/provider clone pending | All 17 migrations, privacy reducers, durable export/media purge/retention, RLS, browser-role revocation, Storage contracts, and deletion replay passed before the temporary volume was destroyed. A real Supabase Restore to a New Project drill, RPO/RTO measurement, and replay remain required |
| Browser/mobile/accessibility |  |  |  |  |
| Product-to-cart release-candidate slice | 2026-08-01 | Browser playback | Pass through cart | Rights-safe synthetic bracelet imported, physically calibrated, render-approved, published, personalized at a public landmark, buyer-approved, and added to the real Shopify cart with the Shopify-owned $49.00 price and a non-sensitive approval label. Evidence: `output/shopify-app-store/screenshots/evidence/` |
| Listing feature/screenshot media | 2026-08-01 | Shopify listing form + hash-locked manifest | Pass/uploaded | The factual 1600x900 feature image and three unique 1600x900 screenshots are saved with exact manifest alt text. Shopify reports no missing-image errors and the listing now has one issue: the reviewer screencast URL |
| Shopify automated checks | 2026-08-03 | Shopify review page after production release + clean review-store reinstall | Pass | Active `coordinate-studio-production-2-rc` contains all three privacy URLs and six ordinary webhook subscriptions. Shopify reports **Passed automated check for common errors** after the embedded reinstall. This verifies the live configuration/HMAC boundary but not genuine customer-data/redaction outcomes |
| Strict submission preflight refresh | 2026-08-03 | Automated staging harness | Expected billing block | Authenticated staging rerun passes 30 of 31 runtime checks. All endpoint, integration, alert, webhook, dead-letter, subscription, and privacy checks pass; only the stale usage event remains. Five pre-submission evidence packages remain. |
| Meter and stale-event reconciliation | 2026-08-05 | Automated staging harness plus Shopify Dev Dashboard | Pass | Shopify Support restored meter creation, the exact `production_ready_export` meter exists, the stale staging event is audit-voided, and every strict automated runtime check passes. Production transport received HTTP 202, but its matching billing event returned `PERIOD_CLOSED` during the review-store trial, so billable usage acceptance remains open. |
| Billable App Event acceptance | 2026-08-18 | Review-store App Home + Shopify Dev Dashboard | Pass | After the public Studio trial ended, bracelet order #1002 generated one new private SVG version and one new idempotent `production_ready_export` event. App Home advanced from 0 to 1 of 300 exports, and Shopify's App Billing Event log reports Success / OK with billing result `SUCCESS` and value 1. |
| Full local quality gate refresh | 2026-08-05 | Automated repository check | Pass | TypeScript, ESLint, Prisma validation, theme performance budgets, both production builds, 154 unit/integration tests, and 17 rendered-route tests pass. |
| V1 feature-claim and live billing audit | 2026-08-11 | Official requirements + review-store playback | Plan-copy pass; billing authority pending | Removed unfinished staff-seat, store-location, and kiosk promises from source plan copy, runtime entitlements, and all three hosted plan cards. After save and reload, the merchant plan page shows only the six factual v1 features while preserving all approved prices, trials, export allowances, and rates. App Home now shows published-product allowance, fails clearly on subscription verification errors, uses current App Bridge navigation, and preserves the export meter boundary. Active Subscription still returns Shopify's internal error. |
| Full local quality gate refresh | 2026-08-11 | Automated repository check | Pass | TypeScript, ESLint, Prisma validation, Shopify theme performance budgets, Next.js and worker production builds, 49 test files / 171 tests, and 18 rendered-route and security-contract tests pass. The candidate has no build-time Google Fonts fetch. |
| Machine-readable submission package | 2026-08-11 | `npm run inspect:shopify-submission` | Pass/fail-closed | The evidence manifest validates the exact staging/production deployment identities, requires a proof reference for every passed gate, separates pre-submission blockers from review-completion approval, and reports the remaining provider, legal, operations, storefront-access, reviewer-replay, and screencast work without treating it as code failure. |
| Final staging candidate promotion and strict refresh | 2026-08-11 | Vercel + authenticated staging harness | Pass | Deployment `dpl_Ck6Wc6Hm7wqWdCz5URE4unfXQ2Bx` is Ready and aliased to the canonical staging domain. Both hosted workers pass and all 31 strict runtime checks pass with no failed/stalled webhooks, dead letters, stale usage, sync errors, or overdue privacy work. Remaining pre-submission evidence: successful App Billing Event, billing lifecycle matrix, provider restore/deletion replay, and reviewer screencast. |
| Exact source-fingerprint promotion | 2026-08-12 | Deterministic release fingerprint + Vercel staging/production | Pass | Staging `dpl_7nf2g2ahQhRrK1jAVUMGtTax1qfp` and production `dpl_92czfH3LLNjQNc5hMogWoPxZofbU` are Ready with identical deployable-source SHA-256 `4f4d303b06027c2c6c32606e1e13cfa07a9ca09cb566d13d1e34267086cc07eb`. All 31 staging and 22 production runtime checks pass. |
| Review-store product/claim consistency | 2026-08-11 | Authenticated App Home playback | Partial | The rights-safe synthetic cuff bracelet is now an active Shopify product and an approved, published Coordinate Studio product with stainless-steel 40 mm × 15 mm geometry, 1 mm margins, and the immutable source render; App Home reports 2 imported and 2 ready. A fresh storefront request correctly reaches Shopify's password gate. Add the current URL/password only to protected reviewer instructions, then replay storefront/cart/paid snapshot/operator production before recording the screencast. |
| Narrow-column storefront correction | 2026-08-12 | Review-store screenshot + DOM geometry + automated contracts | Product-page pass; end-to-end replay pending | The screenshot exposed a viewport-breakpoint overflow inside Shopify's approximately 320 px product-information column and a bracelet frame crossing the curved upper edge. The extension now uses container queries, shrink-safe grid tracks, normal-flow proof layout, and the immutable profile's declared image fit. The bracelet was re-approved against the same immutable source at left 21%, top 49%, width 58%, height 13%, rotation 0. Shopify staging version `coordinate-studio-staging-responsive-rc` (`1086120198145`) and production version `coordinate-studio-production-responsive-rc` (`1086124490753`) are released. Fresh review-store playback loaded the new extension and calibration with a vertically stacked 319 px workspace and zero document overflow. Full source checks and all 31 strict staging runtime checks pass; cart, paid snapshot, and operator replay remain. |
| Shopify pricing meter retry | 2026-08-03 | Shopify App Pricing editor | Blocked by Shopify | Existing Starter plan remained $39/month with a 14-day trial. Creating invoice name `Ready SVG export` and exact handle `production_ready_export` returned `Error creating event handle` before tiers could be saved. |
| Shopify local-code AI self-review refresh | 2026-08-03 | Shopify review skill + live requirements | Conditional pass | 32 likely passes, zero likely failures, two review items: factual release-candidate comparison and App Pricing acceptance. Public decline/upgrade/downgrade/recovery now pass. |
| Production app version audit | 2026-08-03 | Shopify Dev Dashboard | Released and reinstalled | `coordinate-studio-production-2-rc` became active at 17:09 UTC with minimum scopes, six ordinary webhook subscriptions, all three privacy compliance endpoints, the theme extension, and the production origin. The dedicated review store was uninstalled/reinstalled from Shopify, the real uninstall delivery is `OK`, embedded App Home loaded, and the Studio development-store plan was reapproved at no charge. |
| Shopify CLI configuration validation | 2026-08-03 | Official Shopify CLI 4.6.0 | Pass | Default, production, and staging configuration profiles each returned `valid: true` with zero issues. |
| Hosted public rate limits | 2026-08-03 | Credential-free staging acceptance | Pass | `/api/shopify/storefront/session` and `/api/shopify/storefront/places` returned `429`, `Retry-After`, and `x-ratelimit-limit: 30`. The retry-safe bounded harness sent no credentials. A Vercel public-API log rule is staged for owner review; application rate limits remain authoritative because native edge rate limiting is unavailable on the current plan. |
| Merchant pause/resume | 2026-08-03 | Authenticated review-store App Home | Partial pass | Merchant control changed from accepting designs to paused and back to accepting designs. Buyer-side paused denial/ordinary product continuity remains to capture after the password-protected review storefront is unlocked. |
| Production web promotion | 2026-08-03 | Vercel production + public HTTP checks | Pass | Deployment `dpl_D4WjhH229PbJdHeNWw3mddgrm26D` is Ready at `studio.ourcoordinates.com`; health, legal, support, setup, discovery, and embedded routes return 200. |
| Full local quality gate | 2026-08-03 | Automated repository check | Pass | TypeScript, ESLint, Prisma, theme performance budgets, Next.js production build, 46 test files / 136 tests, and 17 rendered-route tests pass. |

Submission remains blocked until every remaining pre-submission row passes and
the legal, operations, provider-recovery, billing, and reviewer-package gates
are complete. The protected-data questionnaire details are complete; Shopify
protected-data **approval** is a review-completion gate, not a circular
prerequisite for clicking Submit for review.
