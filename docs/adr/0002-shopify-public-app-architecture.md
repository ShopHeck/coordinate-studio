# ADR 0002: Shopify public app architecture

- **Status:** Accepted target; implementation pending
- **Date:** 2026-07-18
- **Decision owners:** Product and engineering
- **Related:** `docs/launch/SHOPIFY_APP_STORE_PRODUCTION_PLAN.md`

## Context

Coordinate Studio already has a secure standalone Shopify authorization-code foundation, selected-product import, immutable source media, product webhooks, and tenant-scoped production models. That is useful development work, but it is not the complete public Shopify App Store product.

Shopify's current requirements say that public apps must initiate installation from a Shopify-owned surface, authenticate before presenting app UI, use Shopify billing for app charges, use GraphQL Admin API, and integrate merchant-facing functionality consistently in Shopify Admin. Apps that modify the online store must use theme app extensions.

The commercial product also needs a complete Shopify value loop. Importing product images into a separate Coordinate Studio storefront does not, by itself, help a Shopify merchant sell personalized products through Shopify.

## Decision

The Shopify App Store release will use the following architecture:

1. **Public Shopify app with an embedded merchant workspace.** The Shopify-facing workspace will be a client-routed application shell under a dedicated route boundary. It will load the current App Bridge before other application scripts and authenticate browser-to-backend requests with Shopify session tokens.
2. **Shopify-managed installation and token exchange.** Required scopes are pushed in app configuration. A verified Shopify session token is exchanged server-side for the minimum offline Admin API token. The public install path will not ask for a shop domain or display Coordinate Studio UI before Shopify authentication.
3. **Shopify identity bootstraps tenancy.** A verified shop creates or resolves exactly one Coordinate Studio tenant. The verified Shopify user creates or resolves the initial business-owner membership. Supabase identity remains available for non-Shopify customers and separately invited production staff, but is not a prerequisite before Shopify OAuth.
4. **Theme app extension for shopper personalization.** A product-page app block exposes Coordinate Studio only on merchant-selected products. Merchants enable it through a theme-editor deep link; no theme code is edited directly.
5. **Shopify remains commerce authority.** The shopper adds the configured Shopify variant to Shopify cart with an opaque Coordinate Studio design reference and a safe human-readable summary. Shopify controls product price, discounts, tax, checkout, payment, customer record, and fulfillment. Coordinate Studio never routes a Shopify merchant's buyer through Stripe checkout.
6. **Paid Shopify orders create production work.** A verified, deduplicated paid-order webhook resolves the opaque design reference, freezes the exact approved design/product/render versions, and idempotently creates production jobs. Coordinate Studio stores the minimum order fields needed for production and does not copy buyer address, email, phone, or name for the first release.
7. **Shopify App Pricing bills merchants.** Shopify handles plan approval, upgrades, downgrades, trials, recurring charges, and usage charges. A usage event may be emitted only from an idempotent server ledger after a production-ready export is generated.
8. **The modular monolith remains.** Embedded merchant UI, public design sessions, storefront integration, webhook reducers, billing, and production use cases remain modules in the existing Next.js application and PostgreSQL database until measured constraints justify extraction.

## Minimum initial scopes

- `read_products` for selected catalog import and reconciliation.
- `read_orders` only when the paid-order production loop is ready and the protected-customer-data request has been prepared.

Do not request `read_all_orders`, customer fields, write-order scopes, inventory writes, or theme read/write scopes for v1 unless a separately reviewed use case proves they are necessary. Theme app extensions and deep links should avoid direct theme mutation.

## Data boundary

The Shopify cart/order carries an opaque design reference, never authoritative SVG, price, role, tenant, production status, or unrestricted customer markup. The server resolves that reference through verified shop/product/order context and rebuilds the immutable production snapshot from Coordinate Studio records.

Precise coordinates remain sensitive Coordinate Studio data. Shopify analytics, app usage meters, and listing telemetry must never receive the raw location, address, personalization text, or production file.

## Consequences

- The current `embedded = false` example and manual shop-domain entry are development-only paths and cannot be the public App Store install experience.
- The merchant dashboard needs an embedded authentication boundary in addition to the current Supabase staff boundary.
- The public app needs a theme app extension, paid-order ingestion, protected-customer-data review, Shopify billing, mandatory compliance webhooks, and production operations before submission.
- The existing import, immutable media, design approval, production state machine, SVG export, and tenant-isolation work remains reusable.
- The direct-to-consumer Coordinate Studio storefront can continue using Stripe independently; Shopify-connected buyer transactions must remain in Shopify checkout.

## Official references

- [Shopify App Store requirements](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)
- [Session tokens](https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens)
- [Token exchange](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/token-exchange)
- [Theme app extensions](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions)
- [Shopify App Pricing](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing)
- [Protected customer data](https://shopify.dev/docs/apps/launch/protected-customer-data)

