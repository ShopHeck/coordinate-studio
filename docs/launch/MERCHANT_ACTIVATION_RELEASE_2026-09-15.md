# Merchant activation release — September 15, 2026

## Delivered in this increment

- Merchant homepage: direct Shopify App Store installation, understandable product workflow, central plan pricing and usage terms, and preserved links to direct design, product browsing, and the operator workspace.
- Public first-product guide: exact actions from import through calibration, theme placement, test order, private SVG, and quality control; mobile-friendly troubleshooting and support links.
- Embedded setup progress: server-derived store-scoped evidence; import, calibration, publication, and ready paid-design SVG status. Theme placement stays explicitly unverified rather than treating an opened editor or past order as current proof.
- Billing preparation: fresh provider checks for enforced mutations, bounded cached authority, scheduled-cancellation boundary checks, a staff-cookie publication bypass closed, and serializable product-ceiling recheck. Production stays in `observe` pending the separately documented live lifecycle gate.
- [First-five-merchant playbook and blank tracker](FIRST_MERCHANT_PLAYBOOK.md). No merchants have been contacted or counted as activated by this increment.

## Design decisions

The frontend-design guidance was used to retain the product's existing jewelry-oriented identity: paper `#f5f1ea`, warm white `#fffdf9`, ink `#171714`, charcoal `#2d2b27`, restrained gold `#ad8a4e`, and verification green `#355d45`. Iowan/Baskerville carries display headings; Avenir/Helvetica/Segoe carries controls and body copy. A circular font-variable alias discovered during browser testing was corrected without adding a font download.

The layout keeps the engraving example as the distinctive visual and removes internal engineering language from acquisition copy. No invented sales, reviews, or ranking claims are used.

```text
Brand             Workflow / Plans / Guide / Install
Merchant promise  | Example product + engraving preview
Install + terms   | Explicit example caption
Import + calibrate -> Shopper approval -> Paid SVG
Starter            Studio               Scale
First-product guide / support / existing workspaces
```

## Verification

The full candidate checks below were completed on September 15. The September 16 credential recovery and fresh staging checks are recorded separately below.

- TypeScript and lint passed.
- Unit tests: 54 files, 194 tests passed, including private authentication-diagnostic coverage.
- Rendered-page contracts: 18/18 passed, including existing design/commerce/security routes.
- Production Next.js build passed locally and on Vercel staging.
- Prisma schema validation passed; no migration or new secret required.
- Theme asset budget passed: 8,327 total gzip bytes. Theme source/extension behavior was not changed by this increment.
- Local browser: desktop and 390×844 homepage, pricing and guide checked. Zero horizontal overflow; homepage/header links meet 44px height. Existing `/design/new` still renders at 390px without horizontal overflow.
- The install CTA was clicked and reached the real `apps.shopify.com/coordinate-studio` listing. No new installation or billing approval was submitted.
- Staging database billing replay passed with controlled provider responses; see [billing acceptance](SHOPIFY_APP_PRICING_ACCEPTANCE.md).
- Staging operational preflight: 31/31 checks passed. Its historical submission manifest still reports the September 4 protected-data gate; the current approved status is in `shopify-launch-status.json`.
- Staging public homepage was checked after deployment at 1280×720; approved prices, guide/install links, intended typeface, and zero horizontal overflow were verified. Responsive browser proof above is from the local candidate; the staging viewport override did not take effect and is not counted as an additional mobile pass.
- The unchanged production review-store App Home opened successfully during the staging investigation. No product, plan, order, or production job was mutated in this check.

### Historical staging authentication failure — September 15

The installed **Coordinate Studio Staging** app on `coordinate-studio-dev` fails session bootstrap with `SHOPIFY_SESSION_TOKEN_INVALID`, including after a fresh Admin reload. A fixed-category, server-only diagnostic identifies **SIGNATURE** as the rejected check. The browser's public client ID matches the staging app configuration. No raw token, signature, secret, or claim value was logged; the client still receives the original generic error.

The deployed verifier's security rules have not been relaxed. Shopify's [current ID-token guidance](https://shopify.dev/docs/apps/build/authentication-authorization/implement-token-exchange) still requires verifying the signature with the app's client secret. A Vercel environment metadata read did not return secret values, so it did **not** prove whether Vercel and Infisical matched before re-sync.

The owner approved securely re-syncing the existing Shopify client secret from Infisical **staging** to the **coordinate-studio-staging** Vercel project, redeploying that project, and retrying. The scoped update succeeded on September 15 at 21:32:58 UTC, retaining sensitive-secret storage. The value passed directly through process input without being printed, exported, or written to a file. Infisical was not changed, no rotation occurred, and no production credential was touched. At that point, setup-progress browser acceptance and production promotion were blocked regardless of the passing public/database tests. The successful September 16 retest below supersedes this authentication blocker.

Post-sync result: `dpl_HMpzU29iJ9rMVVvt8BzqZooi3S3i` rebuilt the same candidate and reached READY on the staging alias. A fresh Shopify Admin reload still fails with the fixed **SIGNATURE** rejection in that deployment's logs. The 31 strict staging infrastructure/database checks still pass; these do not exercise App Bridge sign-in.

A separate, staging-scoped [Shopify app credential exchange](https://shopify.dev/docs/api/app-events/2026-07) returned HTTP 400 with no access token. This additional response was not classified as a specific invalid-client code, so it is corroborating failure evidence rather than proof of the exact cause. No App Event, billing event, subscription update, or charge was sent.

Requested owner action on September 15: confirm the current active client secret for **Coordinate Studio Staging** in Shopify Dev Dashboard and update only the project's Infisical **staging** `SHOPIFY_CLIENT_SECRET` if it differs. This source-of-truth replacement or any rotation was separate from the approved re-sync and was not performed by the agent. No secret value was requested in chat.

Owner handoff: the verified [staging app settings](https://dev.shopify.com/dashboard/10292584/apps/403502268417/settings) belong to the **OurCoordinates** Dev Dashboard organization. The displayed public client ID matches the staging configuration; the secret was not revealed or copied from Shopify by the agent. The owner was directed to this repository's Coordinate Studio Infisical project and **Staging** only, without selecting the public production app or sharing the value in chat.

### Authenticated staging gate — passed September 16

After the owner reported the Infisical source update complete, the scoped re-sync updated only `SHOPIFY_CLIENT_SECRET` in **coordinate-studio-staging** at **2026-09-16 19:41:07 UTC**, preserving sensitive-secret storage. The command checked the staging environment, app client ID, destination project, and destination team before applying the value through subprocess input. No value was printed, exported, or written to a file. The agent did not reveal the Shopify secret, change Infisical, rotate credentials, or access production secrets.

The same application candidate was rebuilt as `dpl_HRi9VwBHAE99F6sUotuweMY6Yv6y` and reached READY on the canonical staging alias. A fresh Shopify Admin visit to the installed staging app on `coordinate-studio-dev` now shows the authenticated workspace, with no bootstrap error. The source fingerprint remains unchanged; authentication rules were not relaxed.

Fresh verification on September 16:

- Strict staging operational preflight: **31/31 checks passed**. The historical protected-data submission flag remains separate from the production app's confirmed September 15 approval.
- Focused session-token, bootstrap, application-onboarding, and domain-onboarding tests: **4 files, 13 tests passed**.
- Authenticated checklist: **4 of 7 steps verified**, with **Choose and verify your plan** correctly identified as next. The staging store has no active plan, one imported/ready product, and completed connection, import, preview approval, and publication steps.
- Theme placement still requires a manual storefront check; first paid-design SVG review remains incomplete. Three paid production jobs in the workspace do not by themselves satisfy either step.
- No plan approval, new installation, product publication, export generation, billing event, or charge was performed during this verification.

This closes the staging sign-in blocker and verifies that the checklist renders saved state. It is not evidence of a newly activated or paying merchant, a complete billing lifecycle test, or a production promotion.

## Release identity and rollout

Initial candidate source SHA-256: `4217127628b539508ba902ab1fe764dfef38a9e30c03f533bff0aed10964cef3` (316 files). The final corrected release is identified below.

Credential-recovery staging deployment: `dpl_HRi9VwBHAE99F6sUotuweMY6Yv6y`, READY at [staging-studio.ourcoordinates.com](https://staging-studio.ourcoordinates.com). This September 16 credential re-sync/rebuild replaced `dpl_HMpzU29iJ9rMVVvt8BzqZooi3S3i`. The preceding sequence was `dpl_A46FEhBEr8om6JuzmavG5fpBGiY2` → `dpl_5LEXZCXiAEDKejd8AzuCEiVjXePj` (privacy-safe authentication diagnostics) → `dpl_HMpzU29iJ9rMVVvt8BzqZooi3S3i` (September 15 re-sync). Application source and authentication acceptance rules did not change during either credential re-sync. The later display-corrected staging deployment is recorded below.

Production promotion was explicitly approved by the owner on September 16, with prices and billing settings unchanged. The first candidate was built without switching the canonical domain, passed six deployment-specific checks, and was promoted as `dpl_6CW91m4TqhXA6fHxrm1W2a9JJqBH`. The live homepage, mobile guide, and authenticated 6-of-7 setup checklist rendered successfully, but the billing panel remained on its loading placeholder with a generic error. Deployment logs show successful HTTP 200 responses for both the billing read and provider refresh; the exact client-side exception was not exposed by that build.

The release was rolled back to `dpl_7bptxs7B79xm2rvNBy4AnaDPaECF`. A fresh Shopify Admin reload again displayed the **Studio / active** plan and verified export meter. No plan, price, billing mode, or charge was changed.

The corrective candidate renders saved plan details before an automatic refresh, labels them unverified if refreshing fails, replaces initial loading failures with retry guidance, and records only fixed-category display diagnostics. Five execution-level tests exercise the shipped browser functions, including fresh, stale, explicit-refresh, and failure paths. Full verification passes **199 unit tests**, **18 rendered-page tests**, TypeScript, and lint. Corrective source SHA-256: `2b9626e998a473d0e17e73d0e435804c3c86c26d90a32bfab23d817d98c0ff6d` (317 files). This corrected candidate passed staging and production verification and is now live.

Do not infer promotion from the Vercel staging project's internal `production` target label. Production billing mode is not part of this promotion; its separate lifecycle gate still applies before enabling enforcement.

The September 4 submission fingerprint and receipt remain historical evidence, not the fingerprint for this candidate. Prices, OAuth scopes, hosted pricing plans, and the Shopify theme extension have not changed. No Shopify app-version release is needed for this web-only increment.

### Final deployment result — September 16

- **URL:** [studio.ourcoordinates.com](https://studio.ourcoordinates.com)
- **Target/status:** production / READY; canonical domain assignment independently verified.
- **Deployment:** `dpl_CEMpcM7qncBvJQEZJWVgF5u9hYfP` ([Vercel receipt](https://vercel.com/shophecks-projects/coordinate-studio/CEMpcM7qncBvJQEZJWVgF5u9hYfP)).
- **Framework/build duration:** Next.js 16.2.6 / approximately 83 seconds from build start to READY.
- **Source:** tested working tree based on `66945d2`; no new commit created. The 317-file fingerprint above, not that base commit alone, identifies this release.
- **Matching staging:** `dpl_3XK4Rj3GhQD8uAY7hFwwT9AwSCwQ`; same source fingerprint, 31/31 strict checks, authenticated access and explicit plan refresh passed.
- **Rollback:** `dpl_7bptxs7B79xm2rvNBy4AnaDPaECF` is the preserved prior working deployment. Vercel's [build-before-domain-assignment workflow](https://vercel.com/docs/cli/deploy#skip-domain) was used before each promotion; the rollback was exercised during the first attempt.

Final live acceptance:

- Six deployment-specific checks passed before promotion; all **22 production public checks** passed after promotion. These include integration configuration and anonymous worker rejection, not a new end-to-end test of every external service.
- Merchant homepage and guide render at the canonical production origin. The installation CTA was followed to the real App Store listing without submitting an install or plan approval.
- The initial production attempt verified homepage and guide at **390px** with zero horizontal overflow and visually inspected the homepage at **1280px**. The correction changes billing browser logic and tests only; public layout code is identical. Final-build browser checks confirmed the public pages at 1280px with zero horizontal overflow. A second viewport override did not take effect, so it is not counted as another mobile pass.
- Authenticated review-store App Home displays **Studio / active**, the verified export meter, **2 imported / 2 ready products**, **2 paid production jobs**, and **6 of 7 setup steps verified**. The remaining step is explicitly the manual storefront check.
- Both automatic stale-plan refresh and explicit **Refresh verified plan** completed successfully; the final deployment recorded GET 200 and two POST 200 billing responses. The browser has no billing-error diagnostic or billing-display warnings.
- Prices, Vercel environment configuration, `observe` enforcement mode, app scopes, and theme release remain unchanged. No new plan, charge, usage event, product publication, or production export was created by release verification.

Post-deploy observability: the 36-request sample for the final deployment contained **zero error-level logs and zero HTTP 5xx responses**. The project has **no external Vercel log drains**. Operations-alert configuration remains present, but synthetic alert delivery was not rerun and this release does not establish continuous monitoring. The local Infisical `prod` mirror lacks database/runtime-origin values, so a guarded read-only diagnostic stopped before database access; no credentials were imported or changed.

## Still needed for the business objectives

1. Complete live Shopify billing lifecycle and simultaneous allowance/retry acceptance, then deliberately enable and verify production `enforce`.
2. Complete a real merchant installation and product-to-SVG activation with the merchant's consent and production measurements.
3. Activate five independent merchants and measure trial conversion, collected revenue, support cost, and repeat use. The playbook is preparation, not evidence those outcomes occurred.
