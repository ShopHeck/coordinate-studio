# Shopify storefront runbook

> **Current status:** the standalone development adapter remains functional, Shopify Sprints 7–9 are development-accepted, and Sprint 10 is live-accepted through a Partner-owned public app, dedicated review store, real Shopify test checkout, successful `orders/paid` delivery, and exactly one queued production job with no copied buyer identity/address fields. The full protected-data review, billing, compliance webhooks, rate limits/operations hardening, listing package, and final Shopify review remain later launch gates. The accepted target and complete gap analysis live in `docs/adr/0002-shopify-public-app-architecture.md`, `docs/launch/SHOPIFY_APP_STORE_PRODUCTION_PLAN.md`, and `docs/launch/SHOPIFY_APP_STORE_READINESS.md`.

## Delivered boundary

Shopify is Coordinate Studio's first storefront provider. The application has a reusable development adapter for:

- Owner/admin OAuth initiation and callback validation
- Fresh-HMAC standalone install-style entry at `/api/v1/storefront/shopify/install`
- Sign-in return-path preservation plus guided connect, cancel, and reconnect states
- Signed tenant/user OAuth state and permanent `myshopify.com` shop identity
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

`shopify.app.production.toml.example` is the target managed-installation profile. It uses `embedded = true`, `/shopify` as the App URL, config-managed `read_products,read_orders,write_app_proxy`, the `/apps/coordinate-studio` storefront proxy, and the implemented lifecycle/product/field-limited paid-order webhooks.

The embedded request path is:

1. Shopify serves `/shopify` inside Admin. Its initial HTML contains no merchant or tenant data.
2. The raw route response emits the app client-ID meta tag and makes the current Shopify CDN App Bridge the document's first script without `async`, `defer`, or module semantics.
3. The client obtains a fresh ID token and sends it as `Authorization: Bearer ...` to `POST /api/v1/shopify/session/bootstrap`.
4. The server verifies HS256 signature, audience, issuer/destination shop equality, lifetime, and permanent shop-domain syntax. No body or query value supplies tenant, user, role, or shop authority.
5. On first access, the server exchanges the verified ID token for the Shopify user record plus an expiring offline Admin API token, verifies that the associated user matches the session subject, reads the shop identity through GraphQL, and creates or adopts the tenant.
6. `StorefrontMerchantIdentity` maps the verified Shopify shop/user to an application user and active owner/admin membership. Access and refresh tokens remain AES-GCM ciphertext bound to tenant and shop context.
7. Later embedded API requests resolve their actor through the same session-token verifier and stored membership. Suspension, tenant mismatch, missing capability, or a cross-shop token fails closed.

The embedded shell sends a Shopify-compatible frame-ancestor policy, `private, no-store`, strict referrer policy, and content-type protection. It does not use third-party authentication cookies. The standalone flow below stays available only so the current catalog workflow does not regress while live embedded acceptance is completed.

Shopify may include a short-lived ID token in the embedded launch URL. Next.js incoming-request logging ignores `/shopify` so the complete query string cannot enter development or application logs. Operational events log only stable redacted codes.

## Current standalone development configuration

Use `shopify.app.toml.example` only to exercise the current standalone development path. Do not deploy it as the public App Store profile. Use `shopify.app.production.toml.example` as the managed-installation target; theme extension, Shopify App Pricing, compliance, and order subscriptions are added only in their implementation sprints after handlers exist.

| Setting | Value |
| --- | --- |
| App URL | `${NEXT_PUBLIC_APP_URL}/api/v1/storefront/shopify/install` |
| Allowed redirection URL | `${NEXT_PUBLIC_APP_URL}/api/v1/storefront/shopify/callback` |
| App scopes | `read_products`, `read_orders`, `write_app_proxy` |
| App proxy | `/apps/coordinate-studio/*` → `${NEXT_PUBLIC_APP_URL}/api/shopify/storefront/*` |
| Webhook delivery URL | `${NEXT_PUBLIC_APP_URL}/api/webhooks/storefront/shopify` |
| Config-managed webhook topics | `products/update`, `products/delete`, `app/uninstalled`, field-limited `orders/paid` |
| Payload format | JSON |
| Admin API version | `2026-07` |

For local development, use a stable public HTTPS tunnel and put that origin in `NEXT_PUBLIC_APP_URL`; the OAuth redirect and configured Shopify URL must match exactly. The current development profile uses `embedded = false` and authorization-code OAuth. Because scopes are pushed in the TOML configuration, the authorization URL omits the legacy `scope` query parameter and the code exchange rejects any response missing `read_products`.

## Current development connection experience

This flow is useful for adapter testing but must not be submitted as the public install experience because it can display Coordinate Studio UI before Shopify OAuth and allows manual shop entry.

1. A developer opens the signed install-style entry or the protected Coordinate Studio catalog screen.
2. Shopify sends a signed request to `/api/v1/storefront/shopify/install`. The server verifies the query HMAC and a five-minute timestamp window before preserving the permanent shop domain.
3. If needed, the merchant receives a Coordinate Studio magic link. The verified shop survives the safe same-site return path.
4. The owner sees the exact store and a plain-language explanation of `read_products`, then chooses **Continue to Shopify**.
5. Shopify displays the authorization screen. Cancellation returns as a neutral retry state; success binds the encrypted token to the server-derived tenant and user.
6. The merchant returns directly to product selection. Reauthorization failures show a **Reconnect Shopify** action instead of a broken catalog.

The tester never copies an API key, admin token, webhook URL, client secret, or encryption key. Those values are deployment responsibilities.

## Environment

The sanitized `.env.example` documents required variable names. Store actual values in the project-scoped Infisical development environment; do not commit populated env files or export secret values. Run only the command that needs credentials through `infisical-agent-run -- <command>`.

```dotenv
SHOPIFY_CLIENT_ID="..."
SHOPIFY_CLIENT_SECRET="..."
SHOPIFY_API_VERSION="2026-07"
SHOPIFY_SCOPES="read_products,read_orders,write_app_proxy"
STOREFRONT_CREDENTIAL_ENCRYPTION_KEY="32-random-bytes-as-base64"
SUPABASE_SERVICE_ROLE_KEY="..."
NEXT_PUBLIC_APP_URL="https://your-public-app-origin.example"
SESSION_HASH_SECRET="at-least-32-random-characters"
```

Generate the 32-byte envelope key through the approved secret-management process without displaying it. Do not reuse `SESSION_HASH_SECRET`, the database password, Shopify client secret, or a browser-exposed Supabase key as the envelope key. Rotating the envelope key requires re-encrypting stored tokens or reconnecting stores.

## Current developer workflow from inside Coordinate Studio

1. Sign in with an active `BUSINESS_OWNER` or `ADMINISTRATOR` tenant membership.
2. Open `/dashboard/products`.
3. Enter a development-store name or permanent shop domain. This manual field is not part of the public production target.
4. Approve Shopify access. The callback verifies Shopify HMAC, the same-site HttpOnly state cookie, expiration, tenant, user, and shop.
5. Search the live Shopify source catalog.
6. Select only products Coordinate Studio should offer and choose **Import selected products**.
7. Review the imported draft list. Media failures remain explicit and products never auto-publish.
8. Configure material, millimeter engraving area/safe margins, compatible templates, and per-variant overlay calibration.
9. Approve the render profile. Only then can the product be activated for customers.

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

### Sprint 10 paid-order production

The same raw-body webhook route now accepts config-managed `orders/paid`. Shopify HMAC and permanent shop domain are verified before the shop resolves an active connection and tenant. The subscription requests only order/line identifiers, order label, currency/current totals, financial status, processing time, and `line_items`; the reducer immediately discards all unmodeled fields and never stores buyer identity or address data.

For every line carrying `_coordinate_studio_design`, the reducer requires an approved session from the same connection plus exact Shopify product/variant, local variant, approved project, media, render profile, and schema-v2 binding agreement. A valid line copies the existing approved snapshot into an immutable Shopify-sourced `OrderItem` and creates one production job. Malformed, unknown, wrong-shop, mismatched, or invalid snapshots create a server-only `StorefrontOrderIssue` instead of production output. Ordinary non-personalized lines are ignored.

Webhook ID, `(connection, externalOrder)`, `(order, externalLine)`, and one-job-per-item uniqueness make retries/reordering idempotent. Shopify-sourced orders have nullable buyer contact and `PROVIDER_MANAGED` fulfillment; fabricated customer records are prohibited by a database constraint. Paid-event replay cannot reactivate cancelled work.

The hosted two-store acceptance command is `infisical-agent-run -- npm run test:shopify-sprint10`. The Partner-owned production app and dedicated review store pass real checkout delivery with the exact minimum grant; Shopify monitoring reports the signed paid-order delivery successful, and the database records one immutable item/job with no buyer identity/address fields. Sprint 12 adds field-limited `orders/cancelled` and `refunds/create` reducers. Cumulative refunds cancel only safely stoppable jobs, active/completed work receives an operator warning, and late paid replay cannot reactivate cancelled history. These new topics require a released staging version and real delivery evidence before production release.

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
