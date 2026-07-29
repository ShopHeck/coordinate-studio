# Shopify Sprint 9 delivery record

**Date:** 2026-07-28  
**Status:** Complete and development-accepted

## Outcome

Coordinate Studio now has the Shopify-native shopper loop required before paid-order ingestion: a merchant can deep-link into the product theme editor, add a responsive product app block without editing theme code, and offer a location designer that uses the exact approved immutable product render. A shopper can search or enter a location, choose an allowed template, receive server-recomputed safe-area feedback, approve the design, and add the real Shopify variant to Shopify cart with one opaque reference.

Shopify remains commerce authority. The app block never accepts or returns price, discount, tax, tenant, role, order status, production status, SVG, or raw approved snapshot authority.

## Delivered

- Theme app extension under `extensions/coordinate-studio`:
  - product-template app block;
  - Shopify-CDN JavaScript and CSS assets;
  - responsive desktop/mobile proof;
  - 44px controls, visible focus, reduced motion, keyboard-readable workflow;
  - explicit service fallback that leaves the ordinary product page and cart form usable.
  - editable source outside the deployable extension and deterministic minification into an 8.4 KB Shopify asset.
- Merchant activation:
  - server-generated theme-editor deep link tied to the verified permanent shop and public app client ID;
  - onboarding step inside `/shopify`;
  - no `read_themes` or theme-write scope.
- App proxy:
  - `write_app_proxy` scope and `/apps/coordinate-studio` configuration;
  - decoded/grouped/sorted SHA-256 HMAC verification;
  - five-minute timestamp window;
  - permanent `myshopify.com` validation;
  - cookie-free JSON session tokens;
  - incoming proxy URLs excluded from application request logging.
- Shopper session:
  - server-derived tenant/connection from signed shop;
  - exact active Shopify product and variant link;
  - current published local product;
  - active material/templates and millimeter geometry;
  - approved render profile backed by ready immutable media;
  - revalidation on every preview and approval.
- Design approval:
  - strict Zod location/personalization/confirmation input;
  - deterministic safe-area document;
  - exact immutable media checksum/render version/template version;
  - shop/product/variant binding in the approved snapshot;
  - snapshot schema v2 freezes Mapbox provider, provider ID, label, address, coordinates, and coordinate format;
  - atomic approved `DesignProject` and `StorefrontDesignSession`;
  - opaque `csd_…` cart reference containing no customer data.
- Shopify Ajax cart:
  - real Shopify variant and quantity;
  - private `_coordinate_studio_design` line property;
  - safe visible `Personalization: Coordinate design approved` label;
  - locale-aware `cart/add.js`;
  - no Coordinate Studio Stripe checkout on the Shopify path.

## Routes

| Route | Purpose |
| --- | --- |
| `POST /api/shopify/storefront/session` | Resolve signed shop plus published product/variant and open a short-lived design session |
| `POST /api/shopify/storefront/places` | Session-authorized Mapbox place search |
| `POST /api/shopify/storefront/preview` | Recompute formatted coordinates, deterministic layout, warnings, and approved render |
| `POST /api/shopify/storefront/approve` | Freeze the immutable design and return the opaque Shopify cart handoff |

The Shopify-facing storefront URLs are `/apps/coordinate-studio/session`, `/places`, `/preview`, and `/approve`.

## Persistence

Migration `20260728193930_sprint9_shopify_storefront_design` adds `StorefrontDesignSession` and `StorefrontDesignSessionStatus`. The table uses foreign keys for tenant, connection, local product/variant, and approved design project; state consistency constraints; RLS; and revoked browser-role data privileges.

## Local acceptance evidence

- App-proxy tests cover Shopify's repeated query-parameter signature format, tampering, and freshness.
- Domain tests reject arbitrary Shopify resource IDs and incomplete approval confirmations.
- Prisma formats, generates, validates, and strict TypeScript passes.
- ESLint passes.
- Vitest passes 22 files and 65 tests.
- The worker-compatible production build exposes all four server routes.
- Render/security tests verify the app proxy configuration, theme extension, product-template restriction, cart route, opaque property source, minimum scopes, and absence of order/customer scopes.
- Theme assets remain within Shopify limits; JavaScript is loaded only when the block is present.
- Shopify CLI theme check and release validation pass.
- Supabase development migration `20260728193930_sprint9_shopify_storefront_design` is applied.
- Hosted database smoke confirms the session table, RLS, browser-role revocation, binding constraints, and approved-snapshot consistency.
- Shopify development app version `coordinate-studio-sprint-9-1` is released with an absolute app-proxy target.

## Live acceptance evidence

- The merchant approved only `read_products` and `write_app_proxy`; the embedded workspace reconnected successfully.
- A relative proxy target that Shopify joined under `/shopify` was reproduced as a signed 404, corrected to an absolute HTTPS target, regression-tested, and released.
- The prepared product was published temporarily and the theme editor added and saved the Coordinate Studio block without theme-code edits.
- Desktop and mobile previews loaded the same approved immutable Shopify image and registration used in the product studio.
- Manual Times Square coordinates produced a server-recomputed cardinal-direction preview that fit the approved engraving area.
- All three approval confirmations were required before the server froze the design.
- Shopify cart received real variant `53089323548961`, quantity one, Shopify's price, and the safe visible `Personalization: Coordinate design approved` property without exposing coordinates.
- With the Coordinate Studio application stopped, the block failed closed while Shopify's ordinary Add to cart remained available.
- The application was restored and the temporary Coordinate Studio product publication returned to draft.
- A development Mapbox token was injected at runtime through Infisical without exposing or exporting it.
- Mapbox Geocoding v6 rejected the legacy `poi` type with a reproducible 422; the adapter now omits unsupported legacy types and has regression coverage.
- Live `Times Square, New York` search returned five current results; the Manhattan result was selected and produced `40.757650° N, 73.985950° W`.
- The selected provider label and server preview reached approval, and a new schema-v2 immutable snapshot froze matching Mapbox provider ID, address, label, and coordinates.
- Final hosted database smoke reports three approved sessions, including one valid Mapbox schema-v2 snapshot; all binding, RLS, privilege, and immutable consistency checks pass.
- The temporary test product was returned to draft after final acceptance.
