# Shopify submission blocker closeout

**Post-submission update — September 15, 2026:** Shopify approved and published
the app, approved protected customer data access, and saved Fully visible after
the owner's authorization. The public listing and all three pricing/usage tiers
were verified. See [current launch objectives](LAUNCH_PLAN_2026-09-15.md) and
`shopify-launch-status.json`. Earlier dated entries below retain the historical
submission sequence rather than describing the current approval status.

**Current position:** staging passes every strict automated runtime check, and
production passes all 22 permanent-domain checks. Shopify Support fixed meter
creation and the exact `production_ready_export` meter exists. Partner Active
Subscription authority is restored and reverified the review store's Studio
trial on August 12. Production App Events transport accepts the event, but
billable usage remains open because the trial has no billable cycle. The full
buyer-to-SVG path, production workers, production alerts, and refund outcomes
pass.

Reverified August 5, 2026: the exact meter and all three approved plans exist;
the English listing still has only the reviewer screencast URL missing; and the
corrected production RC and production web snapshot are live. A real export
received HTTP 202 from App Events, while the corresponding App Billing Event
was rejected with `PERIOD_CLOSED` because the active trial has no billing cycle.
Four diagnostic events were audit-voided so they cannot replay as charges. The
safe support packet is `SHOPIFY_APP_PRICING_SUPPORT_ESCALATION_2026-08-03.md`.

Reaudited August 11, 2026 against the current Shopify App Store requirements
and the live review store. Source copy, runtime entitlements, and all three
Shopify-hosted plan cards now describe only the shipped published-product and
ready-SVG allowances plus four factual workflow capabilities. The saved cards
were verified after reload. The app still fails closed when Shopify billing
authority cannot be verified; the current command-level result is
`SHOPIFY_PARTNER_API_AUTH_DENIED`.

Corrective update August 12, 2026: review-store storefront evidence exposed a
narrow product-column overflow and an overlay placed across the bracelet's
curved upper edge. The extension now responds to its own container width and
preserves the immutable render profile's image fit. The bracelet has a newly
approved audit-noted registration at left 21%, top 49%, width 58%, height 13%,
rotation 0. Isolated Shopify staging version
`coordinate-studio-staging-responsive-rc` (`1086120198145`) is released and all
source and strict staging gates pass. Production version
`coordinate-studio-production-responsive-rc` (`1086124490753`) now carries the
same extension repair. Fresh review-store playback loaded the corrected asset
and 21/49/58/13 calibration with a vertically stacked 319 px workspace and no
document overflow. Cart, paid snapshot, operator production, and the final
reviewer replay remain open.

Do not click **Submit for review** until every remaining pre-submission item
below is checked and its private evidence reference is recorded.

## 0. Security rotation — do first

- [x] Rotate the affected Partner API access token.
- [x] Rotate the public app client secret.
- [x] Rotate the development storefront password.
- [x] Store replacements only in the correct environment-scoped Infisical and
      provider settings; never paste values into chat, source, logs, or evidence.
- [x] Reconnect/reinstall as required and prove superseded credentials fail.
- [x] Rotate the staging Shopify client secret once more. The August 1 final
      dashboard audit exposed it to local browser-automation diagnostics, so it
      must be treated as compromised even though it was not committed or copied
      into launch evidence. Update only the scoped staging secret, redeploy and
      reinstall staging, prove the replacement, then revoke the exposed secret.

The app supports Shopify's temporary two-secret overlap through
`SHOPIFY_CLIENT_SECRET_PREVIOUS`; remove that setting immediately after the old
secret is revoked and inbound webhook/session/proxy checks pass.

Completed August 1, 2026:

- The replacement Partner API token passed the live billing-authority query
  before and after Shopify revoked the superseded token.
- Shopify revoked the superseded public-app client secret. The production
  deployment passed embedded-session verification and loaded live Shopify
  product data in the dedicated review store.
- Staging retained its separate app client ID and secret, redeployed
  successfully, and passed App Bridge bootstrap. The temporary
  `SHOPIFY_CLIENT_SECRET_PREVIOUS` setting was removed from both environments.
- Shopify saved the replacement development-store password, and a clean
  storefront password flow unlocked `coordinate-studio-dev.myshopify.com`.
  The value remains only in the staging Infisical scope; temporary browser and
  local process material was cleared after verification.
- The staging Shopify client secret was rotated again on August 1. The primary
  staging store was uninstalled and reinstalled from Shopify's developer
  dashboard, the embedded app and infrastructure gate passed with the
  replacement, Shopify revoked the exposed secret, and the temporary previous
  secret was removed from both staging Infisical and Vercel. Final staging
  deployment: `dpl_AE8CkdtUj513AgHQMCbjDsFwprUX`.

Do not create new public-app billing, webhook, checkout, or screencast evidence
with the superseded credentials.

## 1. Shopify App Pricing authority

- [x] Create the separately authorized production Partner API client with only
      the permission required to read/manage this app's pricing state.
- [x] Configure `SHOPIFY_PARTNER_ORGANIZATION_ID`,
      `SHOPIFY_PARTNER_ACCESS_TOKEN`, `SHOPIFY_APP_GID`, and
      `SHOPIFY_APP_HANDLE` in the scoped staging environment.
- [x] Resolve Shopify's `production_ready_export` meter creation error. The
      exact meter exists with invoice label `Ready SVG export`.
- [x] Replace all three Shopify-hosted plan feature lists with the six factual
      v1 features in `shopify-app-store-listing.en.json`; remove staff seats,
      store locations, and kiosk mode, then verify the saved cards after reload.
- [x] Restore the scoped Partner API authority for the public app's Active
      Subscription query. The August 12 production worker synchronized three
      subscriptions without error; the review store is a current verified
      `TRIALING` Studio subscription with no sync error.
- [ ] Approve a no-trial, review-store-only private acceptance plan with the
      exact meter, or wait for the trial to enter a billable cycle. Do not alter
      the public plan economics merely to complete the test.
- [ ] Run the no-charge development-store lifecycle: first plan, decline,
      upgrade, downgrade, cycle-end cancellation, frozen/past-due, reinstall,
      recovery, allowance denial/recovery, and usage event.
- [ ] Confirm the usage event is billable against the correct meter in Shopify's
      Dev Dashboard; a local `DELIVERED` state or HTTP 202 is insufficient.

The public review store now passes first approval/reinstall, decline, upgrade,
downgrade, and recovery to Studio through Shopify-hosted no-charge contracts.
The embedded app refreshed the final canonical Studio state and restored its
300-export allowance without support or reinstall. App Events accepted a real
production export, but App Billing rejected it with `PERIOD_CLOSED` during the
trial. The combined lifecycle gate remains open for cycle-end cancellation,
canceled/frozen/past-due, allowance denial/recovery, and a successful billable
usage event.

## 2. External operations alerting

- [x] Create a staging-only alert destination owned by Shop Heck LLC. The
      Cloudflare Worker and D1 receipt ledger are deployed, use a 90-day
      retention schedule, and reject ingestion until authenticated.
- [x] Configure only its scoped destination (for example
      `OPERATIONS_ALERT_WEBHOOK_URL` and `OPERATIONS_ALERT_WEBHOOK_TOKEN`)
      through Infisical, and configure the matching Worker `INGEST_TOKEN`.
- [x] Inject one safe synthetic worker/webhook failure and observe the external
      alert with no buyer identity, private coordinates, tokens, or payloads.
- [x] Record acknowledgement ownership, escalation path, and recovery result.

The PII-free delivery harness is implemented as `npm run accept:staging-alert`.
After a fail-closed baseline, the matching scoped Worker and staging application
secrets were configured on August 1. Two synthetic events were accepted by the
independent Cloudflare receiver; the final post-rotation receipt was
`8f571637-fe88-491c-a1b6-452950723a99` and was acknowledged in D1. Shop Heck LLC
owns acknowledgement and escalation: inspect the owner-only Operations view and
provider logs, contain or pause the affected workflow, run the relevant worker
or webhook recovery, and record the terminal result. The payload contained only
the allowlisted code, severity, timestamps, and numeric aggregate metrics.
On August 11, the receiver became explicitly environment-bound. Staging Worker
version `c9cf6c9b-42c5-4216-a5d3-dde6c7ee050c` accepted aggregate-only receipt
`53e20064-97e4-4590-853c-f241d62bcceb`. On August 12, the separately authorized
production Worker/D1 receiver was deployed with its own credential and daily
90-day retention trigger. Receipt `0e07a7c1-dfe2-445d-8ac5-f7b0428ac9e5`
contained only the allowlisted warning code and one numeric metric and was
acknowledged in D1.

## 3. Release-candidate commerce and production evidence

- [x] Unlock the development storefront in the buyer browser without sharing
      the password.
- [x] Complete a synthetic Shopify test checkout from product personalization
      through signed `orders/paid` delivery.
- [x] In embedded **Orders & production**, mark the job ready, generate and
      checksum the private SVG, download with a fresh session token, run QC, and
      complete the job.
- [x] Confirm no buyer name, email, phone, address, or private checkout payload
      was copied into Coordinate Studio.
- [x] Cancel/refund synthetic orders at unstarted, active, and completed stages;
      prove safe cancellation/warnings and late-paid replay protection.

Evidence: real test orders #1001–#1003. The August 12 bracelet order #1002
exposed production schema drift when Shopify's authoritative shipping made the
provider total differ from the intentionally minimal local projection. The
checked-in provider-managed-total migration corrected it. Operator-only,
tenant-matched reconciliation refetched Shopify-authoritative fields and
created exactly one job from the failed signed event. The order then completed
one private SVG, checksum verification, QC, and production closeout. The
projection contains one immutable item/job/file and no buyer name, email, or
shipping address.

## 4. Privacy and compliance delivery

- [x] Save all 9 truthful protected-data questions and request no Level 2 fields.
- [x] Create the production app version
      `coordinate-studio-production-2-rc`. Shopify verifies that it contains all
      three privacy compliance URLs plus the six current ordinary webhook topic
      subscriptions.
- [x] Release `coordinate-studio-production-2-rc` during the owner-approved
      production promotion. Shopify activated it on August 3, 2026 at 17:09 UTC.
      After a Shopify-owned uninstall/reinstall, the common-error automated gate
      passed the mandatory-webhook and HMAC-verification checks.
- [x] Trigger Shopify's official `customers/data_request`, `customers/redact`,
      and `shop/redact` samples against the deployed staging endpoint. All three
      returned HTTP 200 in Vercel on deployment
      `dpl_Ck6Wc6Hm7wqWdCz5URE4unfXQ2Bx` after the exact CLI placeholder-domain
      compatibility fix. Five final-candidate deliveries covering the three
      topics returned HTTP 200. Shopify documents that this tests the endpoint
      but not the deployed subscriptions.
- [x] Verify deduplication, private export, credential/identity revocation,
      media purge, retention scheduling, and terminal evidence without raw body
      retention. The database-backed privacy flow and authenticated worker pass.
- [ ] Confirm the monitored privacy/support inbox workflow.

The active production app version and Shopify's passed common-error check are
the separate subscription/configuration evidence. Genuine customer or shop
redaction events remain operational evidence to retain when Shopify sends them;
they are not manufactured with real customer data merely to satisfy submission.

The owner procedure and provider-side acceptance checklist are now in
`SUPPORT_PRIVACY_INBOX_RUNBOOK.md`. On August 12, the provider filters, Shopify
sender allowlisting, and controlled support/privacy/security/billing routing
tests passed. The gate remains open for a monitored reply and separately
confirmed backup-owner or documented on-call path.

## 5. Recovery and legal approval

- [x] Execute the codeable Postgres 17 recovery rehearsal: all 17 migrations,
      privacy reducers, deletion replay, durable retention, RLS, browser-role
      revocation, storage contracts, and fixture cleanup passed.
- [ ] Use Supabase **Restore to a New Project** from a real staging provider
      backup, measure RPO/RTO, and repeat the deletion/redaction replay there.
      `DISASTER_RECOVERY_REHEARSAL_2026-08-01.md` records the local evidence but
      does not substitute for the provider clone.
- [ ] Obtain qualified legal review of Privacy Policy, Terms, merchant data
      terms, retention/legal-hold bases, and cross-border subprocessors.

The counsel-ready source inventory, product facts, required legal decisions,
and requested sign-off are assembled in
`docs/legal/SHOPIFY_APP_STORE_COUNSEL_REVIEW_PACKET.md`. The gate remains open
until qualified counsel returns approved final language.

## 6. Listing and reviewer package

- [x] Generate the factual 1600x900 feature media.
- [x] Generate merchant-calibration and shopper-approval screenshot candidates.
- [x] Capture the final embedded paid-production queue/SVG/QC screenshot and use
      it instead of the cart backup for the promised production feature.
- [x] Upload at least three unique desktop screenshots and matching alt text.
- [x] Compare the saved hosted plan descriptions and listing fields with
      `shopify-app-store-listing.en.json`; no unfinished feature may remain.
- [x] Finish the rights-safe cuff-bracelet reviewer replay. The Shopify product
      is active, imported as an immutable render, calibrated to stainless steel
      at 40 mm × 15 mm with 1 mm margins, approved, and published; Coordinate
      Studio reports 2 imported and 2 ready. Verify that exact source remains
      identical in the password-protected storefront preview, cart, paid
      snapshot, and operator production before closing this gate.
- [ ] Record a 3–8 minute unlisted English screencast using the exact reviewer
      runbook; blur credentials and use only synthetic identities/locations.
- [ ] Replay the screencast steps against the same deployed build and compare
      every listing/media claim with observable behavior.

The feature-image mode, FAQ, changelog, exact screenshot alt text, listing copy,
one 1600x900 feature image, and three unique 1600x900 screenshots are saved in
Shopify. The upload order, dimensions, hashes, and alt text remain locked in
`shopify-app-store-upload-manifest.json`. Shopify accepted all four media files
and the listing preview reports no missing-image errors. The production
`/merchant-setup` tutorial and `/faq` additional-documentation links are saved
and return 200. The three hosted plan cards were corrected and reverified after
reload on August 11; the reviewer screencast URL remains open.

The review storefront currently returns Shopify's password gate to a fresh
browser. Keep it protected, but place the exact storefront URL and current
password only in Shopify's protected testing instructions and verify them from
a clean session before recording. This is reviewer access evidence, not an app
login or a credential that belongs in the repository.

## 7. Final promotion and submission

- [x] Release Shopify app version `submission-2026-09-04`
      (`1116192276481`) from the validated production configuration. Shopify
      CLI 4.7.1 passed the theme check, bundled the theme extension, validated
      the app configuration, and released the version to users.
- [x] Promote the exact deployable source tree to separate staging and
      production deployments. On September 4, staging
      `dpl_BNZmK95rzeGA7qhhWsr3njBiZH2L` and production
      `dpl_7bptxs7B79xm2rvNBy4AnaDPaECF` carried the identical
      deterministic source SHA-256 recorded in the evidence manifest.
- [x] Reinstall the review store from a Shopify-owned surface; confirm exact
      minimum scopes, App Bridge session tokens, CSP/TLS, proxy, mandatory and
      lifecycle webhooks, billing, and no separate login. The embedded workspace
      loaded with retained calibration/production data, Shopify recorded the
      real `app/uninstalled` delivery as `OK`, and the no-charge Studio plan was
      reapproved and refreshed to `Current plan: Studio`.
- [x] Run `npm run check`.
- [x] Run the authenticated staging workers and strict submission preflight via
      the staging Infisical scope. On August 11, every one of 31 runtime checks
      passed with no failed/stalled webhooks, dead letters, stale usage events,
      subscription-sync errors, or overdue privacy requests.
- [x] Run Shopify automated common-error checks after release and reinstall.
      Shopify reports the gate passed again on September 4 after final app
      version `submission-2026-09-04` was released. Keep the local-code self-review open for
      billing, genuine compliance-topic outcomes, and human/legal evidence; do
      not use the automated pass as a waiver.
- [x] Add and run the permanent-domain production preflight. All 22 checks pass.
- [x] Provision the separately scoped production operations-alert D1/Worker,
      token, and application destination, then observe and acknowledge one
      aggregate-only production receipt. Both authenticated production workers
      also passed without failures or dead letters.
- [x] Submit the final listing with the secured reviewer instructions. Shopify
      accepted the submission on September 4, 2026 and now reports
      **Submitted** with “Success! We received your submission.” Reviewer
      correspondence is routed to the account email already saved in Shopify.

Production deployment `dpl_7bptxs7B79xm2rvNBy4AnaDPaECF` is Ready at
`https://studio.ourcoordinates.com` and matches staging source exactly. The
September 4 staging gate passes all 31 checks, and the production public
preflight passes all 22 checks. The prior authenticated production-worker and
external aggregate operations receipt evidence remains valid; the current local
`prod` Infisical mirror does not contain those probe credentials, so those two
synthetic calls were not replayed during this promotion. Partner subscription
authority is restored;
billable Shopify usage remains blocked only by the review store's trial billing
cycle until a successful asynchronous App Billing Event is recorded.

## Review-completion gate

- [x] Shopify approves Level 1 protected customer data during app review.
      Partner Dashboard confirms Approved Sep 15, 2026.
- [x] App Store review reaches Published. Verified September 15, 2026.

At submission the listing had limited visibility. On September 15, the owner
explicitly authorized **Make fully visible**, and Shopify confirmed **Fully
visible** with discovery through search and app recommendations. The listing is
https://apps.shopify.com/coordinate-studio.

## Current official references

- [Pass app review](https://shopify.dev/docs/apps/launch/app-store-review/pass-app-review)
- [Submit an app for review](https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review)
- [Protected customer data](https://shopify.dev/docs/apps/launch/protected-customer-data)
- [App Store best practices](https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices)
- [Shopify App Pricing](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing)
- [App Events](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing/subscription-billing/build-billing-event)
