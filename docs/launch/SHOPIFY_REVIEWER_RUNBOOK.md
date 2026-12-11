# Shopify reviewer runbook

This is the source document for the secure testing-instructions field and
screencast. Add current test-store credentials only inside Shopify's protected
submission form. Never commit them here.

## Reviewer setup

- App: Coordinate Studio
- Distribution: Public Shopify app
- Required channel: Online Store
- Test store: supplied in Shopify's protected review field
- Storefront access: the review store is password protected; provide the current
  storefront password only in Shopify's protected testing-instructions field
- Separate app login: none; Shopify installation and session identity provision the workspace
- Billing: select the designated no-charge review plan through Shopify's hosted pricing page
- Review product and storefront URL: supplied in the protected review field
- Commerce boundary: Shopify storefront purchases always use Shopify cart and
  checkout. The separate direct-to-consumer catalog in this modular monolith
  uses Stripe only for Shop Heck LLC's own retail orders; it is not linked from
  App Home, never handles a connected merchant's order, and never bills for app access.

## End-to-end review

1. Install Coordinate Studio from the review link and approve the requested
   `read_products`, `read_orders`, and `write_app_proxy` access.
2. The app opens inside Shopify Admin and creates the store workspace. No shop
   domain, API key, access token, or separate Coordinate Studio password is required.
3. Select the designated no-charge plan. Shopify returns to the app, which
   verifies the canonical subscription before showing paid-plan access.
4. Open **Products**. The prepared review product is already calibrated and
   published. To inspect setup, open its variant and review the source image,
   physical dimensions, safe margins, compatible templates, and approved overlay.
5. Use the provided theme-editor link to verify the Coordinate Studio product
   block is enabled on the product template.
6. Open the review product on the storefront using the protected review-store
   access instructions. Enter the synthetic location and
   personalization values provided in the secure review field, approve the
   preview, and add the real variant to cart.
7. Complete checkout with the development-store test payment method provided by
   Shopify. Coordinate Studio does not collect or replace Shopify checkout.
8. Return to Coordinate Studio **Orders & production**. The paid order appears with one
   immutable personalized item and one production job.
9. Open the job, mark it ready, generate the SVG, download it, complete quality
   control, and mark production complete.
10. Open **Operations** to confirm webhook, billing-event, privacy, and durable
    queue signals contain stable status codes without buyer details.
11. Under **Storefront control**, pause personalization and confirm the prepared
    product shows a contained unavailable state while its ordinary Shopify cart
    remains usable. Resume personalization and confirm a new design session opens.

## Failure and recovery checks

- An ordinary product without the app block remains purchasable through Shopify.
- An unpublished or uncalibrated variant cannot start Coordinate Studio personalization.
- A malformed, unknown, or wrong-store design reference creates no production output.
- A refund or cancellation stops unstarted production and flags active work;
  completed history is never erased or silently reopened.
- Uninstall revokes the stored connection. Reinstall requires fresh Shopify
  authority and resynchronizes the current plan without support intervention.
- Opening App Home from a stale direct bookmark shows an instruction to return
  to Shopify Admin instead of a broken page or manual shop-domain prompt.

## Screencast sequence

Record one English walkthrough in this exact order: installation, hosted plan
selection, embedded App Home, product calibration, theme-block activation,
shopper personalization, cart/checkout, paid order, SVG/QC, refund safety, and
operations health. Blur or replace every credential, buyer detail, and private
location. Show only shipped features and the final release candidate.

Use the timestamped six-minute shot list in
`docs/launch/SHOPIFY_APP_STORE_MEDIA_BRIEF.md`. The screencast is reviewer
evidence, not promotional media: narrate expected behavior, show recovery paths,
and do not edit around errors that a reviewer would encounter.

Before recording or submitting, verify the protected field contains the exact
storefront URL and current password, then test both in a fresh browser session.
Never place the password in source control, screenshots, narration, or public
documentation.
