# Shopify storefront runbook

> **Current status:** the embedded Shopify path, calibrated product workflow, shopper/cart handoff, paid-order production, durable privacy/billing workers, cancellation/refund safety, official privacy-sample delivery, and strict submission preflight are implemented. Manual shop entry and standalone OAuth initiation are retired. App Pricing billable-event/lifecycle evidence, production operations configuration, provider restore, protected-data approval, legal approval, reviewer media, and final Shopify review remain external launch gates. The accepted target and gap analysis live in `docs/adr/0002-shopify-public-app-architecture.md`, `docs/launch/SHOPIFY_APP_STORE_PRODUCTION_PLAN.md`, and `docs/launch/SHOPIFY_APP_STORE_READINESS.md`.

## Delivered boundary

Shopify is Coordinate Studio's first storefront provider. The application implements:

- Shopify-owned installation and App Bridge session-token bootstrap
- Permanent verified `myshopify.com` identity without browser tenant authority
- AES-256-GCM encrypted expiring offline/refresh tokens
- GraphQL Admin API `2026-07` product, variant, and media normalization
- Explicit selected-product imports with UUID idempotency keys
- Tenant-scoped provider links and draft-only local products
- Immutable source media mirroring into Supabase Storage
- Versioned draft render profiles per imported variant
- Signed, deduplicated `products/update`, `products/delete`, and `app/uninstalled` webhook handling
- One-shop-to-one-tenant ownership so a webhook domain resolves unambiguously
- Customer catalog gating: imported variants require geometry, a ready immutable asset, and an approved allowlisted render transform
- Approved-design/order snapshots that preserve media checksum and render-profile version

The provider can update commercial draft fields and source media. It cannot create engraving geometry, approve a render profile, publish a product, set checkout price authoritatively, or change historical order/production snapshots.

## Embedded public-app foundation

The checked-in staging and production TOML profiles use `embedded = true`, `/shopify` as App Home, config-managed `read_products,read_orders,write_app_proxy`, the `/apps/coordinate-studio` storefront proxy, and implemented lifecycle/order/compliance subscriptions.

The embedded request path is:

1. Shopify serves `/shopify` inside Admin. Its initial HTML contains no merchant or tenant data.
2. The raw route response emits the app client-ID meta tag and makes the current Shopify CDN App Bridge the document's first script without `async`, `defer`, or module semantics.
3. The client obtains a fresh ID token and sends it as `Authorization: Bearer ...` to `POST /api/v1/shopify/session/bootstrap`.
4. The server verifies HS256 signature, audience, issuer/destination shop equality, lifetime, and permanent shop-domain syntax. No body or query value supplies tenant, user, role, or shop authority.
5. On first access, the server exchanges the verified ID token for the Shopify user record plus an expiring offline Admin API token, verifies that the associated user matches the session subject, reads the shop identity through GraphQL, and creates or adopts the tenant.
6. `StorefrontMerchantIdentity` maps the verified Shopify shop/user to an application user and active owner/admin membership. Access and refresh tokens remain AES-GCM ciphertext bound to tenant and shop context.
7. Later embedded API requests resolve their actor through the same session-token verifier and stored membership. Suspension, tenant mismatch, missing capability, or a cross-shop token fails closed.

The embedded shell sends a Shopify-compatible frame-ancestor policy, `private, no-store`, strict referrer policy, and content-type protection. It does not use third-party authentication cookies. A direct or stale `/shopify` link loads no App Bridge and shows a clean recovery instruction; only launches containing Shopify's shop/host context load App Bridge.

Shopify may include a short-lived ID token in the embedded launch URL. Next.js incoming-request logging ignores `/shopify` so the complete query string cannot enter development or application logs. Operational events log only stable redacted codes.

## Releasing extensions

Each Shopify extension with code (`coordinate-studio-checkout-rules`, `coordinate-studio-order-admin`, `coordinate-studio-order-proof`) has its own `package.json` and lockfile, which a root `npm install` does not install. Release with `npm run shopify:deploy:production` (or `:staging`): it installs every extension's dependencies (`npm run extensions:install`), fetches the checkout-rules function's GraphQL schema for that app (`shopify app function schema`, which needs the signed-in CLI; the file is not committed), and then runs `shopify app deploy` for that config through `npx @shopify/cli@latest`, so a local tool that shadows the `shopify` command cannot interfere. Each app config declares `[network_access] allowed_sources` (required by Shopify since December 8, 2026 for apps with a theme app extension or app proxy): only the app's own origin, which the order proof extension calls. Database migrations are not part of this step; production Vercel deployments apply them (see `docs/engineering/DATABASE.md` → "Applying migrations on deploy").

## Installation boundary

Installation and reconnection start only from Shopify's App Store, Developer Dashboard test-install page, or Shopify Admin. `/dashboard/products` manages an existing verified connection but presents no shop-domain field. The retired `connect` route cannot initiate OAuth, and old `install`/`callback` links perform no token exchange. The tester never copies an API key, admin token, webhook URL, client secret, or encryption key.

## Environment

The sanitized `.env.example` documents required variable names. Store actual values in the project-scoped Infisical development environment; do not commit populated env files or export secret values. Run only the command that needs credentials through `infisical-agent-run -- <command>`.

```dotenv
SHOPIFY_CLIENT_ID="..."
SHOPIFY_CLIENT_SECRET="..."
SHOPIFY_CLIENT_SECRET_PREVIOUS="..." # rotation overlap only
SHOPIFY_API_VERSION="2026-07"
SHOPIFY_SCOPES="read_products,read_orders,write_app_proxy"
STOREFRONT_CREDENTIAL_ENCRYPTION_KEY="32-random-bytes-as-base64"
SUPABASE_SERVICE_ROLE_KEY="..."
NEXT_PUBLIC_APP_URL="https://your-public-app-origin.example"
SESSION_HASH_SECRET="at-least-32-random-characters"
```

Generate the 32-byte envelope key through the approved secret-management process without displaying it. Do not reuse `SESSION_HASH_SECRET`, the database password, Shopify client secret, or a browser-exposed Supabase key as the envelope key. Rotating the envelope key requires re-encrypting stored tokens or reconnecting stores.

Client-secret rotation follows Shopify's overlapping-secret procedure. Outbound
OAuth, token exchange, and App Events use `SHOPIFY_CLIENT_SECRET` only. During
the short rotation window, inbound webhook, App Bridge session-token, and app
proxy verification also accepts `SHOPIFY_CLIENT_SECRET_PREVIOUS`. Revoke the
old Shopify secret only after the new deployment passes embedded, webhook, and
storefront-proxy checks, then remove the previous-secret setting.

The August 1, 2026 rotation rehearsal completed this procedure for the Partner
API token, public production app secret, and development-store password. The
superseded Partner and public-app credentials were revoked; production then
passed embedded-session and live Shopify product-data checks. Staging remained
isolated under its own app client ID and secret and passed a fresh App Bridge
bootstrap after redeployment. `SHOPIFY_CLIENT_SECRET_PREVIOUS` was removed from
staging and production, and the replacement development-store password passed
a clean storefront unlock. Never copy the production app secret into the
separate staging app, even temporarily.

## Current merchant workflow

1. Install/open Coordinate Studio from Shopify Admin; App Bridge verifies shop and user before any merchant data loads.
2. Search the live Shopify source catalog.
3. Select only products Coordinate Studio should offer and choose **Import selected products**.
4. Review the imported draft list. Media failures remain explicit and products never auto-publish.
5. Configure material, millimeter engraving area/safe margins, compatible templates, and per-variant overlay calibration.
6. Approve the render profile and publish explicitly.
7. Add the app block through the verified theme-editor deep link and test the storefront.
8. Use the audited pause/resume control if production capacity or support coverage is unavailable; pausing new designs never removes the ordinary Shopify purchase path.
9. Open **Orders & production** in the same embedded app to review Shopify-paid snapshots, generate/download private SVG versions, run quality control, and complete the explicit production state machine without a second login. **Refresh queue** also retries the latest failed paid-order delivery by refetching authoritative Shopify order fields; it cannot accept a shop, tenant, price, customer, or raw webhook payload from the browser.

Re-running the same import UUID returns the original sync run. Re-importing a selected product updates allowed draft commercial fields and creates a new media/profile version if the provider image changed.

## 1:1 preview guarantee

All customer-facing renderers receive the same approved `StorefrontMediaAsset` URL/checksum and `ProductRenderProfile` version. The allowlisted transform contains only image-fit plus bounded percentage placement/rotation values. The customer-approved design snapshot freezes those identifiers and values again for cart, payment, and production.

“1:1” means the same immutable source render and calibrated overlay are used across surfaces. It does not claim that display color exactly matches physical material or that engraving geometry can be inferred from a photograph.

## Current live-development handoff

The Coordinate Studio Supabase project has the Sprint 7 merchant-identity migration applied. After restoring the automatically paused free-tier project, a hosted database smoke query reconfirmed that the table exists, RLS is enabled, `anon` and `authenticated` data privileges are revoked, and application-user email is optional.

The released development app is embedded, requests only `read_products`, and has passed real install/bootstrap, reload, uninstall, and reinstall against `coordinate-studio-dev.myshopify.com`. The verified identity, active business-owner membership, and encrypted storefront connection resolve to the same tenant.

The first uninstall correctly exposed that the dashboard-created version did not contain the intended webhook subscriptions. `shopify.app.toml` is now the linked source of truth, and released version `coordinate-studio-3` declares exactly `products/update`, `products/delete`, and `app/uninstalled` at the verified raw-body route. A corrected uninstall delivery was recorded and processed; it disconnected the connection and cleared access/refresh ciphertext and granted scopes. Reinstall reused the eligible tenant configuration only after exchanging a fresh credential and restoring the minimum scope.

`coordinate-studio-isolation.myshopify.com` also passed embedded bootstrap. It resolves to a distinct tenant and active connection. The repeatable credentialed isolation smoke test resolves both live session actors through `resolveShopifyEmbeddedActor`, proves own-tenant connection access, and denies cross-tenant reads. Both stores currently share the same Shopify account owner, so a second real staff-user repetition is retained as production hardening rather than a Sprint 7 blocker.

A stable staging origin and clean/incognito installation with third-party cookies blocked remain before production submission.

### Sprint 8 product studio

`/shopify` now uses a fresh App Bridge ID token for every product-studio request. `/dashboard/products` retains Supabase staff authentication. Both boundaries resolve the same server-derived catalog actor and call the same tenant-scoped application/repository services.

The embedded route also registers Products and Orders & production through the
latest App Bridge `s-app-nav` component while retaining an accessible in-page
navigation fallback. Its billing card exposes the server-counted published
product allowance and the committed production-export allowance. The v1 plan
contract intentionally excludes unfinished staff-seat, store-location, and
kiosk promises.

The merchant workflow is:

1. Browse the normalized Shopify catalog. GraphQL media collections may contain images, video, or 3D media; unsupported nodes are ignored without discarding valid image products.
2. Select explicit products. Import creates/refreshes only local drafts and mirrors eligible Shopify images to checksum-addressed Supabase Storage.
3. For each active variant, choose a ready immutable image, material, compatible templates, physical millimeter dimensions, safe margins, and a bounded overlay transform.
4. Save with an expected profile timestamp. A concurrent or stale session receives a conflict instead of overwriting.
5. Approve the exact draft profile. The server revalidates media state, material/template ownership, geometry, and transform.
6. Publish explicitly. The server recomputes every product/variant gate; client readiness indicators are presentation only.
7. Unpublish without deleting approved profiles or historical snapshots.

New Shopify tenants receive a six-material/six-template starter kit during verified bootstrap. Provisioning is idempotent and never overwrites tenant-authored records. No new Sprint 8 database migration is required because the Sprint 6 calibration tables already express the required invariant.

`SUPABASE_SERVICE_ROLE_KEY` is stored only in the project-scoped Infisical Development environment and is injected into the application process through `infisical-agent-run`. Live acceptance first proved the missing-key failure path (`FAILED` media, no approval, disabled publication), then proved idempotent retry, immutable Storage mirroring, calibration, approval, publication, and unpublication after secure runtime injection.

### Sprint 9 shopper block and cart handoff

The product-page extension lives in `extensions/coordinate-studio`. Shopify injects its JavaScript and stylesheet only when a merchant adds the block to a compatible product template. The embedded product studio exposes a verified-shop deep link that targets the main product section; no theme code, theme-write permission, or merchant domain field is required.

The shopper request sequence is:

1. Liquid supplies only the current numeric Shopify product and variant IDs.
2. The block POSTs through `/apps/coordinate-studio/session`. Shopify adds the permanent shop domain, timestamp, path prefix, and HMAC signature.
3. The server verifies the decoded/grouped/sorted signature, freshness, and permanent domain before resolving the active connection. The body cannot choose tenant/shop authority.
4. The repository requires matching active Shopify links, a published local product, active variant/material/templates, millimeter geometry, an approved render profile, and ready immutable media.
5. Later place, preview, and approval calls repeat app-proxy verification and require the 256-bit short-lived session token because app proxies strip cookies.
6. Approval recomputes safe-area geometry and atomically freezes the Shopify binding, exact media checksum, render version, template version, location, text, and deterministic document.
7. The browser receives only a `csd_…` reference and real Shopify variant. It calls the locale-aware Ajax `cart/add.js` route with `_coordinate_studio_design` plus the non-sensitive label `Coordinate design approved`.

Raw coordinates, address, personalization text, tenant IDs, price, SVG, and production state never enter analytics or Shopify cart properties. If the service is unavailable or a variant is unpublished, the block shows a contained fallback while the theme's ordinary product form remains functional.

### Required personalization, fee, and cart handoff (December 11, 2026)

No new access scopes. Everything below works with the existing `read_products` grant.

- **Required personalization.** Merchants tag products `cs-personalization-required`. The Cart and Checkout Validation Function in `extensions/coordinate-studio-checkout-rules` (target `cart.validations.generate.run`) blocks any line of a tagged product without a well-formed `_coordinate_studio_design` reference, at cart and checkout. The function cannot see our database, so it checks shape only; order ingest remains the authority and still records `StorefrontOrderIssue` rows for unknown or invalid references.
- **Activation.** The app does not hold `write_validations`, so it does not call `validationCreate`. The merchant turns the rule on under Settings → Checkout → Checkout rules. App Home lists the step. Unverified on a live store until the function is deployed with `shopify app deploy`.
- **Personalization fee.** The merchant creates an ordinary Shopify product, prices it, tags it `cs-personalization-fee`, and chooses its variant in App Home (`/api/v1/storefront/personalization-fee`). The price lives only in Shopify. Approval freezes `storefrontBinding.personalizationFee.externalVariantId` into the immutable snapshot and returns `cart.feeVariantId`; the storefront adds the fee as a nested child line (`parent_id`) at the same quantity, so removing the item removes the fee.
- **Fee enforcement.** Lines carrying `_coordinate_studio_fee: required` must have nested fee-tagged children covering their quantity at checkout (the function blocks otherwise). Order ingest is the backstop: a paid order whose fee lines fall short still goes to production (the shopper paid for the item), and each short line gets a `PERSONALIZATION_FEE_MISSING` issue in the review queue so the operator can collect the difference.
- **Cart handoff.** The add-to-cart code is a separate lazy asset (`coordinate-studio-cart.js`) loaded only after approval. It honours the theme's quantity input (1–99) and, when the block setting "After add to cart" is "Open cart drawer", refreshes Dawn-family `cart-drawer`/`cart-notification` elements via the Section Rendering API. Other themes fall back to the cart page. It also dispatches a `cart:refresh` event for themes that listen.
- **Deferred.** Editing a design from the cart is not implemented: the shopper removes the line and personalizes again.

### Order proofs for customers and staff (December 11, 2026)

No new access scopes. Two new UI extensions, both opt-in placements by the merchant:

- **`extensions/coordinate-studio-order-proof`** (`purchase.thank-you.block.render` and `customer-account.order-status.block.render`). Reads the buyer's own `_coordinate_studio_design` line attributes, gets a session token, and POSTs the references to `/api/v1/shopify/buyer/design-proofs`. The server verifies the token (HS256 with the app secret, `aud` = client ID, `dest` = shop, ≤ 6-minute lifetime) and returns signed, 15-minute proof URLs only for approved designs of that shop's active connection. The extension renders nothing for orders without designs. Each proof carries its `aspectRatio`; `s-image` defaults to 1/1 and would otherwise letterbox the wide proof into a full-width square. Proofs are capped at 360px wide.
  - The extension needs the `network_access` capability, which must be **approved for each app in the Partner Dashboard** before it can fetch.
  - One codebase serves the staging and production apps: the extension picks the backend origin from the session token's `aud` (the public client ID) using a fixed table in `src/proofs.js`. Add a row there if another app is created.
  - Buyer tokens carry shop context only. They are never accepted where staff identity is required (they lack `iss`/`sub`), and they grant no tenant, order-state, or money authority.
- **`extensions/coordinate-studio-order-admin`** (`admin.order-details.block.render`). Calls `/api/v1/shopify/orders/:id/design-proofs` with the admin ID token that Shopify attaches automatically; the same staff resolution as App Home applies (`production:read`). Shows each item's proof, production status, and a banner for open review issues, with a link back to App Home.
- **Proof images** are rendered from the immutable approved snapshot with the same outline glyphs as production, on a neutral panel. Proof links are bearer URLs, so they expire after 15 minutes and the extensions fetch fresh ones on every render.
- **Deferred:** an order-confirmation email snippet. Liquid cannot sign short-lived URLs, and a long-lived bearer link to the proof is not acceptable.
- **Unverified until deployed:** that checkout and customer-account `s-image` render an SVG source; that `_`-prefixed line attributes reach the extension on both pages; that relative `/shopify` in the admin block's link opens App Home.

### Merchant-editable design templates (December 11, 2026)

No new access scopes or extensions. Templates are now data rather than six hard-coded names.

- **Definition** (`lib/domain/design/template-definition.ts`, `DesignTemplate.canvasDefinition` schema version 3): ordered lines (coordinates, place name, names, date, message, each with a relative size), an optional compass or heart mark, and the merchant's constraints. Constraints are, per field: label, max length (never above the original 40/30/60), required, and uppercase; plus offered fonts, default font, and the smallest text height to engrave. Zod validates every definition; the database stores only validated ones.
- **One engine:** the server, the in-app designer, and the storefront engine all lay out from the definition. The storefront no longer infers anything from template names; it shows the fields, labels, limits, and fonts each definition allows. The server re-checks every constraint at approval (too long, missing required text, disallowed font, text below the minimum height all block approval).
- **Editing:** App Home → Templates. Merchants edit constraints, create a template from one of the six base layouts, or archive one. Edits are version-checked and bump the version. Archiving is refused while it is any product's only template. Free-form layout editing (moving or resizing lines) is deferred.
- **Orders never change:** each approved snapshot now carries the exact definition it was approved against, alongside the template id and version.
- **Existing data:** starter templates seeded before this change (schema version 2) are read as their built-in layout with the original limits, so nothing needs migrating. Starters are now seeded once per slug, so an edited or archived starter is never recreated.
- **Cart text** ("Engraving" line property) now comes from the approved document, so it matches what is engraved (including uppercase) and never includes text from a field the chosen template does not use.

### Additional engraving areas (December 11, 2026)

No new access scopes or extensions. A variant can now carry up to three extra engraving areas besides the main one, for example the back of a pendant, the inside of a ring, or a clasp.

- **Setup:** App Home → product calibration → "Additional engraving areas". Each area has a name shown to shoppers, a size and a uniform safe margin, a text-only template ("Names and Date" or "Short Message", or a merchant template made from those layouts), and an optional "Shoppers must fill this in" switch. The main area must use a template that engraves the location; extra areas must use a text-only one. The server enforces both (422 `STOREFRONT_TEMPLATE_INCOMPATIBLE`).
- **Storefront:** when a variant has extra areas the controller lazy-loads `coordinate-studio-areas.js` (about 1.6 KB gzip) and adds a fieldset per area, with its own live preview, below the main fields. Empty optional areas are left out. Approval is blocked until required areas have text.
- **Approval:** the server rebuilds every area document with the shared engine, using only the fields the area's template collects. An empty required area returns 422 `STOREFRONT_AREA_REQUIRED`; an unknown area returns `STOREFRONT_TEMPLATE_UNAVAILABLE`; text outside an area's safe zone blocks approval like the main area. Each extra area adds its own cart line property (`Back: M + A · 12.10.2022`).
- **Snapshot and production:** the approved snapshot gains an ordered `additionalAreas` list (area geometry, template definition, personalization, document), validated at the boundary. The production SVG places every area side by side in one physical-millimetre file, 5 mm apart, each in a titled `<g id="area-N">`; single-area files are unchanged. The customer proof, the order page, the Shopify Admin production block and the batch manifest (`AdditionalAreas` column) list every area.
- **Not included:** the hosted designer still edits the main area only; extra areas carry no separate fee; a template that is used by an engraving area cannot be archived (409 `TEMPLATE_USED_BY_AREA`).

### Sprint 10 paid-order production

The same raw-body webhook route now accepts config-managed `orders/paid`. Shopify HMAC and permanent shop domain are verified before the shop resolves an active connection and tenant. The subscription requests only order/line identifiers, order label, currency/current totals, financial status, processing time, and `line_items`; the reducer immediately discards all unmodeled fields and never stores buyer identity or address data.

Shopify-owned shipping, tax, discounts, duties, and checkout adjustments can
make the provider total differ from the imported merchandise subtotal. The
database enforces exact component arithmetic for direct orders but permits
that reviewed difference only when `Order.source = SHOPIFY`; Coordinate Studio
does not collect additional checkout or buyer fields simply to reconstruct a
total it does not control. A failed paid-order event can be recovered by
refetching the minimal order and custom-attribute fields through Admin GraphQL
and replaying the same idempotent reducer; raw webhook bodies remain discarded.

For every line carrying `_coordinate_studio_design`, the reducer requires an approved session from the same connection plus exact Shopify product/variant, local variant, approved project, media, render profile, and schema-v2 binding agreement. A valid line copies the existing approved snapshot into an immutable Shopify-sourced `OrderItem` and creates one production job. Malformed, unknown, wrong-shop, mismatched, or invalid snapshots create a server-only `StorefrontOrderIssue` instead of production output. Ordinary non-personalized lines are ignored.

Webhook ID, `(connection, externalOrder)`, `(order, externalLine)`, and one-job-per-item uniqueness make retries/reordering idempotent. Shopify-sourced orders have nullable buyer contact and `PROVIDER_MANAGED` fulfillment; fabricated customer records are prohibited by a database constraint. Paid-event replay cannot reactivate cancelled work.

The hosted two-store acceptance command is `infisical-agent-run -- npm run test:shopify-sprint10`. The Partner-owned production app and dedicated review store pass real checkout delivery with the exact minimum grant; Shopify monitoring reports the signed paid-order delivery successful, and the database records one immutable item/job with no buyer identity/address fields. Sprint 12 adds field-limited `orders/cancelled` and `refunds/create` reducers. Cumulative refunds cancel only safely stoppable jobs, active/completed work receives an operator warning, and late paid replay cannot reactivate cancelled history. These new topics require a released staging version and real delivery evidence before production release.

The production APIs accept either the existing first-party staff session or a
fresh App Bridge bearer token. Both paths resolve the actor, tenant, role, and
capability on the server. The embedded app exposes the full happy path—paid
snapshot review, expected-version transitions, private SVG generation and
audited download, all-three-check QC pass or documented QC failure, and final
completion—so Shopify reviewers and merchants never need a hidden dashboard
URL or a second Coordinate Studio account.

### Sprint 12 billing and submission operations

A stored production-ready Shopify export now enters a leased dispatcher. The
worker obtains a short-lived App Events token from the server-only app
credential, hashes the internal ledger key into Shopify's 64-character limit,
sends only shop ID, meter handle, timestamp, idempotency key, and quantity, and
uses bounded retries/dead letters. Delivery is attempted immediately after the
immutable export and ledger commit; a daily authenticated worker retries
failures and reconciles subscription drift within the current Vercel plan.
Shopify's `202` acknowledgement marks the
internal delivery only; the staging rehearsal separately requires a billable
App Billing Event in Dev Dashboard logs.

August 5 production acceptance established that Shopify's live App Events token
endpoint can return only `access_token` and `token_type`, even though the
documented response also contains expiry and scope. The adapter accepts both
shapes and uses a five-minute cache when expiry is absent. A `202` receipt is
still transport evidence only: the matching asynchronous App Billing Event must
succeed. Trial contracts can return `PERIOD_CLOSED` because they have no current
billing cycle; diagnostic events from that condition must be audit-voided before
another acceptance attempt.

The same authenticated worker refreshes stale subscription state daily
through the canonical Partner API so cancellation, freeze, expiry, downgrade,
and reinstall changes do not rely only on redirect parameters. `/dashboard/operations`
surfaces tenant-scoped stable failure codes and queue counts without raw webhook
bodies, credentials, buyer data, addresses, or coordinates. Infrastructure and
strict submission preflights are documented in the staging rehearsal runbook.

### Privacy compliance foundation

Both Shopify app configurations now declare the mandatory
`customers/data_request`, `customers/redact`, and `shop/redact` topics against
`/api/webhooks/storefront/shopify/compliance`. The endpoint verifies HMAC on
the raw body before parsing, cross-checks header/payload shop identity, resolves
the tenant from the server-side connection, and stores only hashed subject and
resource references. Raw payload/customer contact fields are not persisted.
Shopify CLI's documented sample payload uses the literal
`{shop}.myshopify.com`; only for that exact placeholder, the handler substitutes
the HMAC-verified `X-Shopify-Shop-Domain` before validation. Arbitrary payload
domains are never overwritten and still fail the header/payload identity check.

Data requests with no matching records complete automatically; matching data
enters an owner-only export queue. Customer redaction blanks mutable buyer
fields but leaves immutable production snapshots open for explicit retention
review. Shop redaction immediately blanks OAuth credentials, removes merchant
identities, expires sessions, and archives storefront links, while mirrored
media and retained production records remain open until their purge/review is
confirmed. The operational contract and retention gates are in
`docs/legal/PRIVACY_OPERATIONS.md`. This is local implementation, not proof of
an active production subscription or a completed Shopify privacy review.

### Public Shopify App Store launch gates

Public distribution requires substantially more than OAuth: embedded Shopify Admin authentication, self-service tenancy, product calibration/publication, a theme app extension, Shopify cart/checkout handoff, paid-order ingestion, Shopify billing, protected customer data, compliance webhooks, rate limits/CSP/queues/monitoring, production deployment, listing assets, and end-to-end review evidence.

Use the [production plan](../launch/SHOPIFY_APP_STORE_PRODUCTION_PLAN.md) as the execution order and the [readiness matrix](../launch/SHOPIFY_APP_STORE_READINESS.md) as the release gate. These are platform responsibilities, never merchant setup tasks.
