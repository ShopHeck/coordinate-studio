# Shopify App Store AI self-review

**Reviewed:** August 1, 2026

**Source:** Shopify's live local-code self-review requirements

**Scope:** Repository evidence, current Partner-owned listing state, and recorded
staging acceptance. This does not replace Shopify's automated checks or human
review.

## Summary

✅ **Likely passing:** 31

❌ **Likely failing:** 0

⚠️ **Needs review:** 3

⏭️ **Groups skipped:** 9

Shopify selected these requirements as locally checkable. Shopify will still
review live behavior, listing media, account configuration, and additional
requirements during submission.

## Live automated-check result

Shopify's production review page currently reports **Webhook error** for both
mandatory privacy subscriptions and HMAC verification. This is not a local-code
failure: the active `coordinate-studio-production-1` snapshot contains only four
ordinary webhook subscriptions and predates the privacy subscription now in the
repository. Unreleased `coordinate-studio-production-2-rc` was created on
August 1 and Shopify shows all three compliance URLs plus six current ordinary
webhook topic subscriptions. Keep this result red until the owner deliberately
releases the RC, reinstalls, exercises real deliveries, and reruns Shopify's
check; do not attest around it.

## ⚠️ Requirements that need review

⚠️ **1.1.4 Use only factual information**

**Why this needs attention:** The uploaded feature media and desktop screenshots
still require a final production comparison, and the reviewer screencast has not
been recorded or linked.

**What was detected:** The saved listing uses shipped, factual behavior. Its
introduction, details, five capabilities, five discovery terms, web-search
content, plan comparisons, and screenshot alt text are kept in a tested listing
contract. A factual 1600x900 feature asset and three release-candidate
screenshots now cover merchant calibration, shopper approval, and embedded
paid production/SVG. All four manifest-locked images and their exact alt text
are now saved in Shopify with no missing-image errors. The form is down to one
issue, the screencast URL; no final factual-media attestation should be made
until the screencast and production comparison pass.

⚠️ **1.2.2 Implement Shopify App Pricing or the Shopify Billing API correctly**

**Why this needs attention:** Recurring App Pricing is configured, but the real
usage meter and complete public-plan lifecycle have not completed acceptance.

**What was detected:** Shopify saved and reloaded the revised Starter, Studio,
and Scale prices, 14-day trials, `/shopify` redirects, and listing disclosures.
The exact `production_ready_export` meter still fails with Shopify's generic
`Error creating event handle`. The app now hard-caps included exports whenever
the verified subscription lacks that meter, so unavailable overage billing
cannot become unbilled production volume in enforcement mode.

⚠️ **1.2.3 Allow pricing plan changes**

**Why this needs attention:** Upgrade, downgrade, cancellation, frozen-store,
denial, allowance recovery, and reinstall behavior must be proven with the
revised public plans.

**What was detected:** Merchants can open Shopify's hosted plan page and refresh
canonical subscription state without contacting support or reinstalling. The
three revised recurring plans are configured, but the complete public-plan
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
- Shopify storefront designs add the real variant to Shopify cart and use
  Shopify checkout.
- Stripe is isolated to Shop Heck LLC's separate direct retail catalog and
  never handles a connected Shopify store order or Shopify app fee.
- Customer personalization becomes a tenant-authorized immutable production
  snapshot while Shopify retains buyer identity and fulfillment authority.
- The storefront integration is a theme app extension with no Theme or Asset
  API mutation.

## Resources

- [App Store requirements documentation](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)
- [Best practices for apps](https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices)
- [About billing for your app](https://shopify.dev/docs/apps/launch/billing)
- [Submitting your app for review](https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review)
