# Shopify external launch handoff — July 29, 2026

> Historical handoff. Use `SHOPIFY_APP_STORE_READINESS.md` and
> `STAGING_SUBMISSION_REHEARSAL.md` for the current August 1 launch position.

## Current outcome

Coordinate Studio now has a Partner-owned public Shopify app, a permanent
production origin, and a dedicated review store. The full merchant-to-production
acceptance path has run successfully:

1. Install the public app from Shopify.
2. Resolve the verified merchant and isolated tenant.
3. Import one selected Shopify product.
4. Calibrate and approve its immutable source render.
5. Publish the Coordinate Studio product configuration.
6. Enable the theme app block.
7. Approve a coordinate design on the real storefront.
8. Add the personalized variant to Shopify cart.
9. Complete Shopify test checkout.
10. Receive one successful signed `orders/paid` webhook.
11. Store one non-identifying immutable order item.
12. Create exactly one queued production job with zero ingestion issues.

This proves Sprint 10's real external acceptance path. It does **not** mean the
app is ready to submit to the Shopify App Store.

## Production identifiers

- Partner organization: `Shop Heck LLC`
- Public app: `Coordinate Studio`
- Shopify app ID: `403999752193`
- Active version: `coordinate-studio-production-1`
- Production origin: `https://studio.ourcoordinates.com`
- Review store: `coordinate-studio-review.myshopify.com`
- Granted scopes: `read_products`, `read_orders`, `write_app_proxy`
- API contact: `shopheckllc@gmail.com`
- Primary listing language: English

Secrets are intentionally excluded from this document.

## External actions completed

- Public App Store distribution selected.
- Level 1 protected-data purpose selected as `Store management`; level 2
  identifying fields were not requested.
- Production app URLs, proxy, scopes, extension, and webhook subscriptions
  released through Shopify CLI.
- Permanent custom domain and TLS active through Vercel.
- Production Shopify credential synchronized to Vercel and Infisical.
- Superseded credentials revoked after rotation.
- Dedicated generated-data review store created.
- Public app installed and granted the exact minimum scopes.
- Theme block enabled and saved.
- Real Shopify test checkout completed.
- Shopify monitoring shows one successful `orders/paid` delivery and zero
  failed paid-order deliveries.
- Live data audit confirms one item, one job, zero issues, and no copied buyer
  identity/address fields.
- English App Store listing shell created.
- Branded 1200×1200 app icon generated and uploaded.
- Partner emergency email and phone contact added and recognized by Shopify.
- App capabilities accurately selected as `embedded` and `online store`.
- Shopify's automated common-error scan started after the configuration gates
  cleared; it is still processing asynchronously.

## Completed account handoff

### App icon

The uploaded listing icon is sourced from:

`public/coordinate-studio-shopify-app-icon.jpg`

The file is 1200×1200 JPG and below Shopify's 1 MB limit. The PNG source is:

`public/coordinate-studio-shopify-app-icon.png`

### Partner emergency contact

The monitored emergency email and phone number are now configured. Shopify's
review checklist reports `Added an emergency contact for your account`.

### 3. Recover administrative access to the live Supabase project

The production application and service-role audit can reach the live project,
but the Supabase account currently open in the browser reports that it does not
have dashboard access to that project. Before merchant beta, the business owner
must have administrative ownership, billing visibility, backup access, and a
tested recovery path.

## Engineering gates before truthful submission

Implement these before completing Shopify attestations or clicking **Submit for
review**:

1. Release and staging-accept the locally implemented mandatory compliance
   webhooks and typed/idempotent request queue.
2. Finish the merchant export, mirrored-media purge, 90/180-day retention
   runners, backup expiry/restore replay, and counsel-approved legal exceptions.
3. Deploy and legally approve the locally implemented privacy policy, terms,
   support, and deletion-contact pages.
4. Configure Shopify App Pricing plans, prices, welcome links, the Partner API
   client, and App Events credentials. The local/dev subscription reducer,
   entitlement gates, embedded summary, and export usage ledger now pass; real
   plan lifecycle and provider delivery acceptance remain.
5. Rate limits for install, storefront, imports, webhooks, and exports.
6. Webhook/error monitoring, alerts, retry queues, and restore rehearsal.
7. Operator export/QC repetition for the real test order.
8. Cancellation/refund reducers before subscribing to those topics.
9. Accessibility, mobile/browser, and storefront performance evidence.
10. Listing copy, screenshots, reviewer instructions, screencast, and support
    runbook.

## Shopify review-page gates still visible

- English listing content
- Protected customer data request
- Automated common-error scan result, including mandatory compliance webhooks
- Embedded App Bridge/session-token checks
- AI self-review and App Store requirements confirmation

The review page now reports:

- `Fixed requirement issues with configuration`
- `Added an emergency contact for your account`
- `Selected app capabilities: embedded, online store`

The protected-data questionnaire must remain incomplete until the corresponding
privacy, retention, consent, merchant-agreement, encryption, and deletion
controls are real. Development access is not approval for public distribution.

## Release stop rule

Do not submit while billing, compliance webhooks, privacy/retention controls,
legal/support pages, reviewer materials, or production ownership/recovery are
missing. Do not check an attestation based only on planned work.
