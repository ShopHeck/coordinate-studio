# Shopify App Store AI self-review

**Reviewed:** August 3, 2026

**Source:** Shopify's live local-code self-review requirements

**Scope:** Repository evidence, current Partner-owned listing state, and
authenticated staging acceptance. This does not replace Shopify's automated
checks or human review.

## Summary

✅ **Likely passing:** 32

❌ **Likely failing:** 0

⚠️ **Needs review:** 2

⏭️ **Groups skipped:** 9

Shopify selected these requirements as locally checkable. Shopify will still
review live behavior, listing media, account configuration, and additional
requirements during submission.

## Live account result

- The English listing has one remaining form issue: reviewer screencast URL.
- Public plans are saved at $39, $99, and $249 per month with 14-day trials.
- A fresh `production_ready_export` creation attempt returned Shopify's
  `Error creating event handle` before tiers could be saved.
- Active version `coordinate-studio-production-2-rc` contains the
  three minimum scopes, six ordinary webhook subscriptions, all three privacy
  compliance endpoints, the theme extension, and the production origin.
- A clean Shopify-owned uninstall/reinstall loaded the embedded workspace with
  no separate login, then Shopify reported **Passed automated check for common
  errors**. Dev Dashboard records the real `app/uninstalled` delivery as `OK`.
- The no-charge Studio public plan was reapproved after reinstall and the app
  refreshed to `Current plan: Studio`; the export meter is still absent.
- Public-plan decline, Scale upgrade, Starter downgrade, and Studio recovery
  now pass through Shopify-hosted no-charge approvals without support or
  reinstall. The final refresh restored the verified 300-export Studio limit.
- Production deployment `dpl_D4WjhH229PbJdHeNWw3mddgrm26D` is Ready at the
  permanent origin, and every health/legal/help/setup/discovery route returns
  200. The listing now saves the production tutorial and FAQ resource links.
- The authenticated strict staging gate passes 30 of 31 runtime checks; only
  one stale usage event remains blocked by the missing meter.

The owner-approved RC promotion is complete. Do not attest the self-review or
submit until every remaining billing, genuine compliance-delivery, listing,
legal, and operational evidence gate is truthful.

## ⚠️ Requirements that need review

⚠️ **1.1.4 Use only factual information**

**Why this needs attention:** The four listing images are uploaded, but the
reviewer screencast and final release-candidate claim replay are incomplete.

**What was detected:** Listing copy, pricing disclosures, SEO fields, features,
image dimensions, hashes, upload order, and alt text are locked to shipped
behavior. The listing reports only the missing screencast URL. A final factual
comparison must be performed against the exact released candidate.

⚠️ **1.2.2 Implement Shopify App Pricing or the Shopify Billing API correctly**

**Why this needs attention:** Shopify accepts the recurring plans but still
rejects the valid usage meter, so the real usage event and complete public-plan
lifecycle cannot pass.

**What was detected:** The application uses Shopify App Pricing, verifies
canonical subscriptions through the Partner API, and keeps enforcement in
`observe`. It hard-caps included exports if a verified meter is absent. The
approved meter handle and overage rates remain inactive and are not advertised
as active.

## ❌ Requirements that are likely failing

None detected in the local codebase.

## Skipped groups

- **5.2 Payment** — No Shopify payment extension or `write_payment_gateway` scope.
- **5.3 Payment facilitator** — Opt-in review not requested.
- **5.4 Purchase option** — No subscription-contract, customer-payment-method, or payment-mandate scopes.
- **5.5 Product sourcing** — Opt-in review not requested.
- **5.6 Checkout customization** — No checkout UI extension target.
- **5.7 Sales channel** — No `channel_config` extension.
- **5.8 Post purchase** — No post-purchase extension.
- **5.9 Mobile app builders** — Opt-in review not requested.
- **5.10 Donation** — Opt-in review not requested.

## Positive code evidence

- Embedded administration uses Shopify App Bridge session tokens and token
  exchange instead of third-party cookie or browser-storage authority.
- Installation starts from Shopify and never asks the merchant to type a shop
  domain or API credential.
- Selected merchant products are imported through the GraphQL Admin API.
- The storefront theme app extension adds the real variant to Shopify cart and
  preserves Shopify checkout authority.
- The app requests only `read_products`, `read_orders`, and `write_app_proxy`.
- The verified-shop theme-editor deep link installs the app block; no Theme or
  Asset API mutation is used.
- Customer personalization is visible to the merchant in the embedded
  production workspace and becomes a tenant-authorized immutable snapshot.
- Merchants can decline, upgrade, downgrade, and recover among all three public
  plans through Shopify's hosted pricing surface, then refresh server-verified
  entitlements without contacting support or reinstalling.

## Resources

- [App Store requirements documentation](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)
- [Best practices for apps](https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices)
- [About billing for your app](https://shopify.dev/docs/apps/launch/billing)
- [Submitting your app for review](https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review)
