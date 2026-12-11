# Shopify App Store AI self-review

**Reviewed:** August 18, 2026

**Toolkit:** Shopify AI Toolkit `shopify-app-store-review` 1.9.1

**Source:** Shopify's live `app-store-ai-self-review-requirements` contract,
fetched on the review date

**Scope:** Current local repository evidence, deterministic tests, rendered
contracts, and a read-only TLS check of the production origin. This report does
not replace Shopify's automated checks or human review.

## Summary

✅ **Likely passing:** 34

❌ **Likely failing:** 0

⚠️ **Needs review:** 0

⏭️ **Groups skipped:** 9

Shopify selected these requirements as checkable against a local codebase.
Shopify will still review live behavior, listing content, merchant-facing UX,
account configuration, and additional requirements after submission.

## ⚠️ Requirements that need review

None detected in the current local codebase.

## ❌ Requirements that are likely failing

None detected in the current local codebase.

## Skipped groups

- **5.2 Payment** — No Shopify payment extension and no `write_payment_gateway` scope.
- **5.3 Payment facilitator** — Opt-in review was not requested.
- **5.4 Purchase option** — No subscription-contract, customer-payment-method, or payment-mandate scopes.
- **5.5 Product sourcing** — Opt-in review was not requested.
- **5.6 Checkout customization** — No checkout UI extension target.
- **5.7 Sales channel** — No `channel_config` extension.
- **5.8 Post purchase** — No post-purchase extension.
- **5.9 Mobile app builders** — Opt-in review was not requested.
- **5.10 Donation** — Opt-in review was not requested.

## Positive code evidence

- App Home loads Shopify's current `app-bridge.js` before the application
  script and sends a fresh App Bridge ID token with each embedded API request.
- Server-side session verification checks signature, audience, issuer,
  destination shop, expiry, issue time, and the trusted tenant membership.
- Managed installation never asks a merchant for a store domain or API key.
  Existing merchant records and encrypted offline tokens are refreshed on
  reinstall instead of creating an install-once dead end.
- Shopify product and shop operations use the GraphQL Admin API. No general
  REST Admin API client or direct theme/asset mutation was found.
- The theme app extension adds the merchant's real variant through Shopify
  cart and preserves Shopify checkout authority. The separate direct catalog's
  Stripe flow is contract-tested as mutually exclusive from Shopify commerce
  and Shopify merchant billing.
- Shopify App Pricing is the merchant billing authority. The application reads
  the canonical subscription, supports Shopify-hosted plan changes, enforces
  server-side entitlements, and sends idempotent App Billing Events.
- Requested scopes are limited to `read_products`, `read_orders`, and
  `write_app_proxy`; none of the five specially restricted scopes are present.
- The Online Store integration is a theme app block, includes a theme-editor
  deep link and setup guide, and returns collected personalization and paid
  production state to the merchant's embedded workspace.
- No payment gateway, third-party POS, marketplace, agency marketplace,
  shipping reordering, external refund, lending, fake-review, incentivized
  review, admin-advertisement, or automatic full-screen behavior was found.
- The production health endpoint returned HTTP 200 over a certificate-valid
  HTTPS connection (`ssl_verify_result=0`).

## Validation performed

- TypeScript: passed
- ESLint: passed
- Prisma schema validation: passed
- Vitest: 50 files and 173 tests passed
- Rendered application contracts: 18 passed
- Next.js production build: passed
- Theme extension performance budget: passed at 8,327 gzip bytes total
- Production TLS/health check: passed

## Release-control note

The AI requirements review passes, but the repository's separate submission
inspector reports that the current 306-file source fingerprint does not match
the recorded staging/production release-candidate fingerprint. The reviewer
screencast gate has been updated from pending to passed, so the remaining
pre-submission work is to deploy the exact reviewed source (or intentionally
review the already deployed candidate), rerun the external acceptance checks,
and record matching release fingerprints before the final Shopify attestation.

The protected-customer-data decision remains a Shopify review-completion gate.
Billing lifecycle hardening, qualified legal approval, and the provider restore
rehearsal remain tracked launch-hardening items.

## Resources

- [App Store requirements documentation](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)
- [Best practices for apps](https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices)
- [About billing for your app](https://shopify.dev/docs/apps/launch/billing)
- [Submitting your app for review](https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review)
