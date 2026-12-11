# Shopify App Store AI self-review

**Reviewed:** September 4, 2026

**Toolkit:** Shopify AI Toolkit `shopify-app-store-review` 1.9.1

**Source:** Shopify's live `app-store-ai-self-review-requirements` contract,
fetched on the review date

**Scope:** Exact 306-file release source, deterministic tests, rendered
contracts, strict staging acceptance, and the production permanent-domain
preflight. This report does not replace Shopify's automated checks or human
review.

## Summary

✅ **Likely passing:** 34

❌ **Likely failing:** 0

⚠️ **Needs review:** 0

⏭️ **Groups skipped:** 9

Shopify selected these requirements as checkable against a local codebase.
Shopify will still review live behavior, listing content, merchant-facing UX,
account configuration, and additional requirements after submission.

## ⚠️ Requirements that need review

None detected in the exact release source.

## ❌ Requirements that are likely failing

None detected in the exact release source.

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
  destination shop, expiry, issue time, and trusted tenant membership.
- Managed installation never asks a merchant for a store domain or API key.
  Reinstall refreshes existing merchant records and encrypted offline tokens.
- Shopify product and shop operations use the GraphQL Admin API. No general
  REST Admin API client or direct theme/asset mutation was found.
- The theme app extension adds the merchant's real variant through Shopify cart
  and preserves Shopify checkout authority. Direct Stripe commerce remains
  contract-separated from Shopify storefront commerce and merchant billing.
- Shopify App Pricing is the merchant billing authority. The server reads the
  canonical subscription, enforces entitlements, and emits idempotent App
  Billing Events.
- Requested scopes remain limited to `read_products`, `read_orders`, and
  `write_app_proxy`; none of Shopify's specially restricted scopes are present.
- The Online Store integration is a theme app block with a theme-editor deep
  link and setup guide. Production output remains behind server-derived tenant
  and operator authorization.
- Generated SVG is allowlist-built, contains no user-authored markup, and is
  stored privately with checksum verification.
- Public production health, privacy, terms, support, data-deletion, FAQ,
  merchant-setup, changelog, robots, and sitemap routes return successfully over
  the permanent TLS origin.

## Validation performed

- TypeScript: passed
- ESLint: passed
- Prisma schema validation: passed
- Vitest: 50 files and 173 tests passed
- Rendered application contracts: 18 passed
- Next.js production build: passed
- Theme extension performance budget: passed at 8,327 gzip bytes total
- Staging submission acceptance: 31 of 31 checks passed
- Staging privacy and billing workers: passed with zero failures or dead letters
- Staging rate limits: both public routes returned `429` with required headers
- Staging external alert: delivered successfully
- Production permanent-domain preflight: 22 of 22 checks passed
- Shopify automated common-error check: passed after the final app-version release
- Production authenticated worker and alert replay: not rerun because the local
  `prod` Infisical mirror does not contain those probe credentials; production
  health still confirms both integrations are configured, and the prior durable
  receipts remain recorded in the launch evidence

## Release control

The reviewed source fingerprint is
`31fbacf244a8e4caf873801441741f5829edb43413de1a51ea88d37d95eb8099`.
It is recorded for both Ready deployments:

- Staging: `dpl_BNZmK95rzeGA7qhhWsr3njBiZH2L`
- Production: `dpl_7bptxs7B79xm2rvNBy4AnaDPaECF`

Shopify app version `submission-2026-09-04` (`1116192276481`) was built,
validated, and released from `shopify.app.production.toml` after the web
promotion, so the active app configuration and theme extension correspond to
the final submission candidate.

The strict submission-package inspector therefore has no pre-submission source
or evidence blocker. Protected-customer-data approval remains a Shopify
review-completion gate. Extended billing lifecycle coverage, qualified legal
approval, and the provider restore rehearsal remain tracked launch-hardening
work and are not represented as complete.

After Shopify's automated common-error check passed, the AI-review acknowledgment
and App Store requirements attestation were completed. Shopify accepted the
submission on September 4, 2026 and now reports the app as **Submitted** while a
reviewer is assigned.

## Resources

- [App Store requirements documentation](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)
- [Best practices for apps](https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices)
- [About billing for your app](https://shopify.dev/docs/apps/launch/billing)
- [Submitting your app for review](https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review)
