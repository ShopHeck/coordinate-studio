# Shopify Sprint 10 delivery record

## Outcome

The paid Shopify order now crosses into Coordinate Studio production through one verified, tenant-derived, fail-closed reducer. Shopify remains the authority for checkout, price, payment, customer data, and fulfillment. Coordinate Studio stores only the operational fields needed to make the approved personalized line: shop/order/line/product/variant identifiers, order label, quantity, captured amounts/payment state, opaque design reference, and the existing immutable design snapshot.

No buyer name, email, phone, billing address, or shipping address is requested or copied.

## Delivered

- Minimum config-managed scopes: `read_products`, `read_orders`, and `write_app_proxy`
- Field-limited `orders/paid` subscription using the existing raw-body HMAC endpoint
- Lossless parsing for Shopify numeric identifiers larger than JavaScript's safe integer range
- Webhook-ID deduplication plus order/line/job database uniqueness for reordered deliveries
- Server-derived tenant/shop authority from the verified permanent shop domain
- Strict paid-order and line-item Zod normalization
- Exact lookup of the opaque `_coordinate_studio_design` cart property
- Shop, product, variant, approved-project, media, render-profile, and snapshot binding checks
- Immutable schema-v2 `OrderItem.designSnapshot` reuse by the existing production/export services
- One production job per personalized line, with quantity captured on that job's source item
- Server-only `StorefrontOrderIssue` queue for malformed, unknown, cross-store, mismatched, or invalid snapshots
- Operator-visible manual review section with no production output for failed bindings
- Explicit `SHOPIFY` order source and provider-managed fulfillment presentation
- Cancellation safety fix: a paid-event replay cannot reactivate an already cancelled direct or Shopify production order
- RLS and revoked `anon`/`authenticated` data privileges on the new review table

## Hosted acceptance evidence

The development Supabase migration is applied. The repeatable two-store flow proves:

1. One valid personalized paid line creates one immutable order item and one production job.
2. A second/reordered reduction of the same Shopify order creates no duplicate item, issue, or job.
3. An unknown opaque reference creates no production output and enters review.
4. A design reference belonging to the other connected store creates no production output and is classified `WRONG_SHOP`.
5. Buyer identity and address fields remain null/unpersisted.
6. The storefront schema-v2 snapshot parses through the production boundary and creates allowlisted SVG.
7. The review table has RLS enabled and no direct `anon` or `authenticated` data privileges.

The linked Supabase performance advisor reports no warnings. The security advisor reports one project-level warning—leaked-password protection is disabled—which predates this slice and belongs in Sprint 11 hardening.

## Permanent hosting acceptance

On July 29, 2026, the Next.js application was deployed to the Vercel project
`shophecks-projects/coordinate-studio` and assigned the permanent production
origin `https://studio.ourcoordinates.com`. Shopify-managed DNS contains the
dedicated `studio` record; the existing storefront, email, and root-domain
records were not changed.

The Partner-owned public Shopify app version `coordinate-studio-production-1`
is active with:

- App Home: `https://studio.ourcoordinates.com/shopify`
- App proxy: `https://studio.ourcoordinates.com/api/shopify/storefront`
- Webhooks: `https://studio.ourcoordinates.com/api/webhooks/storefront/shopify`
- Scopes: `read_products`, `read_orders`, and `write_app_proxy`

Production verification proved:

1. HTTPS and the health endpoint return `200`.
2. The health response reports database, Supabase, production Storage, Mapbox, and Shopify readiness.
3. A real catalog query reaches PostgreSQL and returns the seeded product.
4. The installed development-store app loads from the permanent origin and reports the exact granted scopes.
5. Unsigned webhook and app-proxy requests fail closed with `401`.

Stripe remains intentionally unconfigured in this deployment. Shopify remains
the checkout, payment, and fulfillment authority for the Shopify app flow.

## External acceptance evidence

On July 29, 2026:

1. Public App Store distribution was selected in the Partner organization, and
   the level 1 `Store management` protected-data purpose was selected without
   requesting level 2 identifying fields.
2. A dedicated `Coordinate Studio Review` development store installed the
   Partner-owned production app and granted exactly `read_products`,
   `read_orders`, and `write_app_proxy`.
3. One generated Shopify product was imported, calibrated, approved, published,
   and enabled through the theme app block.
4. A shopper approved a coordinate design, added the personalized variant to
   the real Shopify cart, and completed checkout through Shopify's test gateway.
5. Shopify monitoring reports one successful `orders/paid` delivery and zero
   failed deliveries for the production app.
6. The live database contains one Shopify-sourced paid order, one immutable
   personalized item, exactly one queued production job, and zero storefront
   order issues. Buyer name, email, phone, billing address, and shipping address
   remain null.
7. Production Shopify credentials are synchronized to Vercel and Infisical,
   exposed predecessor credentials were revoked, and the replacement deployment
   passes health and signed-HMAC fail-closed checks.

## Remaining closeout

Hosted replay acceptance continues to prove idempotency, but Shopify's delivery
log does not expose a safe one-click replay for this real delivery. Complete one
operator SVG export/QC repetition, return the generated product to draft, and
remove test artifacts after the review package has captured its screenshots.
The full protected-data questionnaire remains intentionally incomplete until
the privacy, retention, merchant-agreement, and compliance-webhook controls
exist; development access is not App Store approval.

Cancellation/refund topics remain intentionally absent. Sprint 11 must add reducers first; those reducers may flag or stop eligible active work, but must never erase or regress completed production history.
