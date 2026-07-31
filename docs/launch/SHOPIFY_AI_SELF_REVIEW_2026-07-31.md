# Shopify App Store AI self-review

**Reviewed:** July 31, 2026

**Source:** Shopify's live local-code self-review requirements

**Scope:** Repository evidence plus already recorded staging acceptance. This
does not replace Shopify's automated checks or human review.

## Summary

✅ **Likely passing:** 31

❌ **Likely failing:** 0

⚠️ **Needs review:** 3

⏭️ **Groups skipped:** 9

Shopify selected these requirements as locally checkable. Shopify will still
review live behavior, listing content, account configuration, and additional
requirements during submission.

## ⚠️ Requirements that need review

⚠️ **1.1.4 Use only factual information**

**Why this needs attention:** Final screenshots, category/tags, pricing fields,
and screencast require human comparison with the release candidate.

**What was detected:** The listing draft is deliberately limited to shipped
features and bans testimonials, superlatives, unapproved prices, and unshipped
claims. Final media and Partner Dashboard entry do not yet exist.

⚠️ **1.2.2 Implement Shopify App Pricing or the Shopify Billing API correctly**

**Why this needs attention:** Code uses Shopify App Pricing and the public
recurring plans now exist, but the real usage meter and complete lifecycle have
not completed acceptance.

**What was detected:** Shopify saved the approved Starter, Studio, and Scale
monthly prices, 14-day trials, `/shopify` redirects, and listing disclosures.
The exact `production_ready_export` meter failed account creation with a
generic Shopify error, and only the private no-charge development plan has
been accepted end to end.

⚠️ **1.2.3 Allow pricing plan changes**

**Why this needs attention:** Upgrade, downgrade, cancellation, frozen-store,
denial, and recovery behavior must be proven with real Shopify contracts.

**What was detected:** Merchants can open Shopify's hosted plan page and refresh
canonical subscription state without contacting support or reinstalling. The
three public recurring plans are configured, but the complete public-plan
lifecycle matrix remains unexecuted.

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

## Important commerce evidence

- Embedded administration authenticates through Shopify session tokens and
  does not rely on third-party cookies or browser storage.
- Shopify products are imported only from the verified merchant connection via
  the GraphQL Admin API.
- Shopify storefront designs add the real variant to Shopify Ajax cart and use
  Shopify checkout.
- Stripe is isolated to Shop Heck LLC's separate direct retail catalog. Direct
  orders explicitly persist `Order.source = DIRECT`; Stripe sessions include
  `commerceSource = DIRECT`; attachment, cancellation, and verified webhook
  reduction also require a persisted direct order. Stripe never handles a
  connected Shopify store order or Shopify app fee.
- Customer personalization collected on the Online Store appears in the
  tenant-authorized order and production dashboards as the immutable approved
  design; Shopify retains buyer identity and fulfillment authority.
- The theme integration is a theme app extension with detailed in-app setup and
  a Shopify theme-editor deep link. No Theme/Asset API mutation is used.

## Resources

- [App Store requirements documentation](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)
- [Best practices for apps](https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices)
- [About billing for your app](https://shopify.dev/docs/apps/launch/billing)
- [Submitting your app for review](https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review)
