# API and server-action boundaries

## Conventions

- Browser-facing JSON uses `/api/v1`; provider callbacks use `/api/webhooks`.
- Prefer server actions for same-origin authenticated form mutations that do not need a public API contract.
- Inputs are parsed with Zod and return stable error codes.
- Every protected operation receives server-derived actor/tenant context.
- Mutation requests carry an idempotency key where retries can duplicate effects and `expectedVersion` where concurrent edits can collide.
- Success uses `{ data, meta? }`; errors use `{ error: { code, message, fields?, requestId? } }`.
- Sensitive resources return 404 for inaccessible IDs when revealing existence is unnecessary.
- Expensive/public mutations consume a server-owned fixed-window rate-limit
  bucket before domain work. Network subjects are HMAC-hashed; authenticated
  buckets use server-derived tenant IDs; verified Shopify webhook buckets use
  the validated shop. Raw addresses are never persisted.

## Public/application HTTP contracts

| Method and path | Auth | Use case | Status after Sprint 5 |
| --- | --- | --- | --- |
| `GET /api/health` | Public | Liveness/config readiness | Implemented |
| `GET /api/v1/catalog/products` | Public + server tenant | Active catalog | Implemented persistent repository + labeled development fallback |
| `GET /api/v1/locations/search?q=&lat=&lng=` | Public + hashed-network limit | Normalized Mapbox search | Implemented; optional proximity; 60 requests/minute |
| `GET /api/v1/locations/reverse?lat=&lng=` | Public + hashed-network limit | Normalized Mapbox reverse geocode | Implemented; shared 60 requests/minute search budget |
| `POST /api/v1/design-projects` | Guest + tenant/guest limit | Validate/create project | Implemented with opaque session cookie; 20 creates/5 minutes |
| `GET /api/v1/design-projects/:id` | Guest owner + tenant/actor limit | Resume stored draft | Implemented; inaccessible IDs return 404; 120 reads/minute |
| `PATCH /api/v1/design-projects/:id` | Guest/user owner + tenant/actor limit | Versioned location update | Implemented; stale writes return 409; shared 120 mutations/minute |
| `DELETE /api/v1/design-projects/:id` | Guest/user owner + tenant/actor limit | Versioned archive | Implemented; ordered designs cannot be archived; shared mutation budget |
| `PATCH /api/v1/design-projects/:id/design` | Guest/user owner + tenant/actor limit | Save validated personalization and canonical geometry | Implemented; approved/archived projects are locked; shared mutation budget |
| `POST /api/v1/design-projects/:id/approve` | Guest/user owner + tenant/actor limit | Recompute geometry and freeze a confirmed version | Implemented; all confirmations must be literal `true`; 20 approvals/minute |
| `POST /api/v1/design-projects/:id/duplicate` | Guest/user owner + tenant/actor limit | Copy saved project into a new editable aggregate | Implemented; approval metadata is never copied; shared mutation budget |
| `POST /api/v1/design-projects/:id/claim` | Supabase user + matching guest session + tenant/user limit | Transfer guest ownership | Implemented; explicit action and audit record; shared mutation budget |
| `GET /api/v1/auth/session` | Optional Supabase session | Return non-sensitive auth readiness/identity summary | Implemented; no-store |
| `GET /api/v1/cart` | Guest/user owner | Load or create the actor's active/pending cart | Implemented; account access claims/merges its guest cart |
| `POST /api/v1/cart/items` | Guest/user owner | Add one owned approved design at current server price | Implemented; no client price or tenant field accepted |
| `PATCH /api/v1/cart/items/:itemId` | Owner | Versioned quantity change and reprice | Implemented; active carts only |
| `DELETE /api/v1/cart/items/:itemId` | Owner | Versioned removal | Implemented; active carts only |
| `POST /api/v1/checkout-sessions` | Owner | Prepare immutable order/payment and create/reuse Stripe Checkout | Implemented; UUID idempotency key required |
| `POST /api/v1/checkout-sessions/cancel` | Owner | Expire provider session and recover cart | Implemented; order/payment become cancelled/failed |
| `GET /api/v1/orders/:orderId` | Guest/account owner | Poll verified order/payment state | Implemented; inaccessible IDs return 404 |
| `GET /api/v1/production/jobs` | Active tenant staff; Shopify App Bridge or Supabase session; `production:read` | Tenant production queue | Implemented; embedded Shopify review path and first-party dashboard share the server-derived tenant/capability boundary |
| `GET /api/v1/production/jobs/:jobId` | Active tenant staff; App Bridge or Supabase; `production:read` | Immutable order/job review | Implemented; inaccessible IDs return 404 |
| `PATCH /api/v1/production/jobs/:jobId/status` | Active tenant staff; App Bridge or Supabase; `production:manage` | Expected-version state transition | Implemented; state machine is server authority |
| `POST /api/v1/production/jobs/:jobId/qc` | Active tenant staff; App Bridge or Supabase; `production:manage` | Required QC pass/fail | Implemented; pass requires every check |
| `GET /api/v1/production/orders/:orderId` | Active tenant staff; App Bridge or Supabase; `order:read` | Paid order, snapshots, jobs, and audit | Implemented; tenant scoped |
| `POST /api/v1/production/exports` | Active tenant staff; App Bridge or Supabase; `export:generate` | Generate/store versioned SVG from job snapshot | Implemented; job ID/version/idempotency only |
| `GET /api/v1/production/files/:fileId/download` | Active tenant staff; App Bridge or Supabase; `export:generate` + tenant/operator limit | Authorized private file delivery | Implemented; App Bridge download uses a fresh session token; checksum/size verified and audited; 30 downloads/minute |
| `POST /api/v1/storefront/shopify/connect` | No installation authority | Reject legacy manual initiation with `SHOPIFY_INSTALL_FROM_SHOPIFY_REQUIRED` | Retired for App Store compliance |
| `GET /api/v1/storefront/shopify/install` | Legacy bookmark only | Redirect to non-authoritative App Home; accepts no shop/tenant authority | Retired for App Store compliance |
| `GET /api/v1/storefront/shopify/callback` | Legacy bookmark only | Redirect to non-authoritative App Home; performs no token exchange | Retired for App Store compliance |
| `POST /api/v1/shopify/session/bootstrap` | Shopify App Bridge session token | Verify Shopify user/shop, exchange minimum token, resolve tenant/owner/connection without browser tenant input | Shopify 7 development-accepted: bootstrap/reload, uninstall/reinstall, fresh credential, and two-store isolation pass |
| `GET /api/v1/shopify/billing` | Shopify App Bridge session token | Return the tenant-scoped cached Partner API subscription projection, published-product allowance, and committed export usage | Development-accepted; no provider mutation |
| `POST /api/v1/shopify/billing` | Shopify App Bridge session token | Resolve the trusted shop/tenant, query `activeSubscription` through the Partner API, reject unknown or mismatched plan/shop state, and persist only an allowlisted projection | Development-accepted; Partner API client and real plan acceptance remain external |
| `POST /api/v1/shopify/orders/reconcile` | Shopify App Bridge session token + `production:manage` | Retry the latest failed paid-order event by refetching Shopify-authoritative fields; the verified shop and server-derived tenant must match | Implemented; idempotent event/order keys and explicit operator refresh prevent duplicate jobs |
| `POST /api/shopify/storefront/session` | Fresh verified Shopify app-proxy signature | Resolve the permanent shop and published Shopify product/variant links; create a short-lived opaque design session | Shopify 9 implemented |
| `POST /api/shopify/storefront/places` | Verified app proxy + design-session token | Search Mapbox only after the shop/product/variant-bound session is reauthorized | Shopify 9 implemented |
| `POST /api/shopify/storefront/preview` | Verified app proxy + design-session token | Recompute template geometry against the currently approved immutable media/profile | Shopify 9 implemented |
| `POST /api/shopify/storefront/approve` | Verified app proxy + design-session token + literal confirmations | Freeze the immutable Shopify-bound design and return only an opaque cart reference plus real variant ID. Optional `areas` (max 3, unique `areaId`; text fields and font per extra area); the server rebuilds every area document | Shopify 9 implemented; extra areas December 11, 2026 (422 `STOREFRONT_AREA_REQUIRED` for an empty required area) |
| `GET /api/v1/storefront/products` | Owner/admin + trusted tenant | List normalized Shopify products available for explicit selection | Implemented |
| `POST /api/v1/storefront/imports` | Owner/admin + trusted tenant | Run idempotent selected-product draft import and immutable media mirror | Implemented |
| `GET /api/v1/storefront/imports/:syncRunId` | Owner/admin + trusted tenant | Read tenant-scoped sync progress and reviewable errors | Implemented |
| `GET /api/v1/storefront/calibration` | Staff with `catalog:manage`; App Bridge or Supabase session | Load tenant-scoped imported variants, ready media, materials, templates, profiles, and computed publication gates | Shopify 8 implemented |
| `POST /api/v1/shopify/buyer/design-proofs` | Checkout / customer-account extension session token (shop only; no tenant or staff authority) + hashed-network limit (60/minute) | Exchange the buyer's own `csd_…` references (1–20, strict body) for 15-minute signed proof URLs, each with the proof image's `aspectRatio` (`width/height`, from the approved snapshot) | Implemented December 11, 2026. Unknown, foreign-shop, unapproved, or disconnected-store references are omitted, never confirmed. CORS `*` (bearer token, no cookies) |
| `GET /api/v1/shopify/orders/:orderId/design-proofs` | Admin UI extension ID token; verified staff with `production:read`; tenant/user limit (120/minute) | Proofs, production status, and open review issues for one Shopify order | Implemented December 11, 2026. Order must belong to the actor's tenant and the token's shop; `data: null` when the order has no ingested designs. CORS `*` |
| `GET /api/v1/storefront/design-proofs/:reference?exp=&sig=` | Signed URL (HMAC, 15-minute expiry) + hashed-network limit (240/minute) | Customer proof SVG rendered from the immutable approved snapshot | Implemented December 11, 2026. Allowlist renderer only; `image/svg+xml` with sandboxing CSP and `nosniff`; 404 for bad signatures or unavailable designs |
| `GET/POST /api/v1/storefront/templates` | Staff with `catalog:manage`; App Bridge or Supabase session; POST tenant/user limit (20 per 5 minutes) | List active design templates with their definitions and the base layouts; create a template from a base layout (`{layoutKey, name, description?}`, strict) | Implemented December 11, 2026. Tenant from the trusted actor; slug generated server-side; at most 40 active templates; audit-logged |
| `PATCH /api/v1/storefront/templates/:templateId` | Same as above | Change a template's constraints: name, description, per-field label, max length, required, uppercase, offered fonts, default font, minimum text height. Body must carry `expectedVersion` | Implemented December 11, 2026. Version-checked (409 on conflict); lines and mark stay those of the base layout; every value validated by `templateDefinitionSchema`; bumps the version; audit-logged |
| `DELETE /api/v1/storefront/templates/:templateId?expectedVersion=` | Same as above | Archive a template and remove it from products | Implemented December 11, 2026. Refused (409 `TEMPLATE_LAST_FOR_PRODUCT`) if any product would be left with no active template, and (409 `TEMPLATE_USED_BY_AREA`) while an engraving area uses it; approved designs keep their snapshot copy |
| `GET/PATCH /api/v1/storefront/personalization-fee?connectionId=` | Staff with `catalog:manage`; App Bridge or Supabase session | Read or audit-change the per-connection personalization fee variant. PATCH accepts only `{connectionId, externalVariantId}`; the connection must belong to the trusted tenant, and the server re-reads the variant from Shopify (active, tagged `cs-personalization-fee`, not tagged `cs-personalization-required`, price above zero). Price and currency are recorded from Shopify, never from the browser | Implemented December 11, 2026 |
| `GET/PATCH /api/v1/storefront/availability` | Staff with `catalog:manage`; App Bridge or Supabase session | Read or audit-change the tenant storefront personalization pause switch; browser cannot supply tenant/user authority | Shopify submission hardening implemented |
| `PATCH /api/v1/storefront/render-profiles/:variantId` | Staff with `catalog:manage`; trusted tenant | Save expected-version material, geometry, templates, immutable asset, and bounded transform; published edits return the product to draft. Optional `additionalAreas` (max 3; name, size, margins, `templateId`, `required`; unique names) | Shopify 8 implemented; extra areas December 11, 2026. Templates must belong to the tenant (404) and be text-only for extra areas and location-engraving for the main area (422 `STOREFRONT_TEMPLATE_INCOMPATIBLE`) |
| `POST /api/v1/storefront/render-profiles/:variantId/approve` | Staff with `catalog:manage`; trusted tenant | Recompute every calibration gate and approve the exact version/asset | Shopify 8 implemented |
| `PATCH /api/v1/storefront/products/:productId/publication` | Staff with `catalog:manage`; trusted tenant | Explicit publish/unpublish; publish recomputes all active-variant gates server-side | Shopify 8 implemented |
| `POST /api/webhooks/storefront/shopify` | Verified Shopify signature and permanent shop domain | Deduplicate product lifecycle, uninstall, minimal paid-order, cancellation, and refund events; derive tenant from the verified connection and preserve completed production | Paid flow live-accepted; cancellation/refund staging delivery pending |
| `POST /api/webhooks/storefront/shopify/compliance` | Verified Shopify signature + matched server-side shop connection | Deduplicate mandatory data request/redaction topics, revoke credentials/identities, and enqueue private export/media-purge work with a 30-day deadline | Development-accepted; staging/real delivery remains |
| `GET /api/v1/privacy/requests` | Owner/admin with `privacy:manage` | List tenant-scoped request status, deadlines, counts, and non-PII evidence | Implemented locally |
| `PATCH /api/v1/privacy/requests/:requestId` | Owner/admin with `privacy:manage` | Versioned export/erasure confirmation, dated legal hold, or reopen | Implemented locally; literal confirmation required |
| `GET /api/v1/privacy/requests/:requestId/export` | Owner/admin with `privacy:manage` | Download an unexpired private JSON export after byte-length/SHA-256 verification | Implemented and development-accepted |
| `GET /api/internal/workers/privacy` | `CRON_SECRET` bearer only | Schedule tenant retention work, reclaim/lease durable jobs, and process a bounded batch | Implemented; production secret/schedule acceptance pending |
| `GET /api/internal/workers/shopify-billing` | `CRON_SECRET` bearer only | Lease committed usage events, deliver idempotent App Events, and reconcile stale subscriptions through the canonical Partner API | Implemented locally; staging meter/log acceptance pending |
| `POST /api/webhooks/storefront/shopify` (`orders/paid`) | Verified Shopify signature | Build a non-identifying order projection and idempotently create production jobs from opaque design references; invalid/cross-shop bindings enter review | Shopify 10 implemented and hosted-database accepted |
| `POST /api/webhooks/storefront/shopify` (`orders/cancelled`, `refunds/create`) | Verified Shopify signature | Cancel safe unstarted jobs, flag active work, aggregate refund quantity, and never erase or reopen completed history | Shopify 12 local; real staging delivery pending |

The public App Store target has retired manual shop-domain entry and pre-install Coordinate Studio sign-in. `/shopify` and session-token bootstrap are the only authority path. Old standalone endpoints cannot initiate OAuth or exchange credentials and only provide safe recovery behavior for stale links.

The internal privacy worker never accepts a tenant, job type, object path,
retention cutoff, or privacy-request scope from the caller. The authenticated
route schedules server-derived tenant jobs; persisted payloads contain only
internal IDs and a schema version. Storage deletion occurs through provider
adapters before metadata deletion, so a database retry can safely repeat a
missing-object delete.

## Request rate limiting

### Merchant activation release (September 15, 2026)

`GET /api/v1/shopify/onboarding` requires a verified App Bridge session and `catalog:manage`. Both tenant and connection come from server authentication, never query parameters. It returns only step labels/statuses and aggregate progress derived from stored product calibration, publication, verified plan state, and ready paid-order SVGs. It uses the billing-read rate-limit policy and private/no-store headers. It neither reads theme configuration nor marks theme placement complete; this remains a manual storefront check. Progress is presentation, not authorization, and is refreshed after product, plan, and production operations.

Billing views now include `verification: { allowed, needsRefresh, reason }`. Cached authority expires after 15 minutes and at known trial/cycle boundaries. App Home refreshes a stale view through the existing authenticated POST. In `enforce` mode, every publish/export mutation rechecks the existing canonical Partner API operation. Provider errors fail closed with a retryable 503, absent authority returns 402, and plan ceilings return 409. Scheduled cancellation retains the still-valid cycle; redirects and pending plan changes never grant authority.

Product publication enforces billing in the application service for both staff-cookie and Shopify-session callers. It derives the billing connection from the product's tenant-owned active link, and rechecks the product ceiling in the serializable publication transaction. Unpublishing remains available without billing approval. No route, permission, scope, pricing, or schema migration is needed to enable these checks. Production `enforce` remains a separate release gate; the default is still `observe` until live lifecycle acceptance.

The development-accepted limiter covers Shopify storefront
session/search/preview/approval calls, direct guest/user design create/read/write/approve,
direct Mapbox lookup, tenant-scoped catalog imports, production exports and
private production downloads, verified-shop lifecycle/compliance webhooks, and
embedded billing reads/synchronization, and operator-initiated paid-order
reconciliation. Counters are atomically incremented in
`RequestRateLimitBucket`; the table has RLS enabled and no direct `anon` or
`authenticated` privileges. Exceeded requests return `429` with `Retry-After`
and bounded rate metadata. Limiter persistence failures return `503` rather
than silently bypassing the control. The authenticated daily worker removes
expired buckets so hashed operational subjects do not accumulate indefinitely.

Production still needs provider-edge firewall rules and hosted load/failure
acceptance; application rate limits are not a DDoS service.

Production endpoints fail closed when neither a verified App Bridge identity nor a verified Supabase identity with active tenant membership is present. No endpoint accepts tenant, staff role, order status, production status, price, approved snapshot, SVG content, storage path, checksum, or byte size as authoritative browser input.

Shopify app-proxy routes are mounted at the storefront path `/apps/coordinate-studio/*`. Shopify signs the decoded, grouped, sorted query parameters with the shared app secret; the server verifies that signature and a five-minute freshness window before using the permanent `shop` domain. The POST body never supplies shop or tenant authority. Every later request also presents the short-lived random session token in the JSON body because app proxies strip cookies.

## Stripe webhook

Stripe is an explicitly separate direct-commerce provider, not Shopify app
billing and not a checkout option for a connected Shopify store. Direct order
creation writes `Order.source = DIRECT`; Stripe sessions and payment intents
carry `commerceSource = DIRECT`; attachment, cancellation, and webhook
reduction additionally require the persisted order source to be `DIRECT`.
Shopify storefront approvals instead return the real Shopify variant and an
opaque private property to Shopify Ajax cart, after which Shopify remains the
checkout/payment authority.

`POST /api/webhooks/stripe` must:

1. Read raw body.
2. Verify `stripe-signature` with the endpoint secret.
3. Insert the unique provider event before side effects.
4. Reduce supported event types transactionally.
5. Return 2xx only when processed or already processed.
6. Leave unsupported but valid events recorded with an explicit ignored disposition.

Sprint 4 implements this contract. Supported Checkout events are normalized before persistence; the stored payload is a PII-free internal summary. The reducer validates test/live mode, internal metadata, Checkout session ID, amount, currency, and payment state. A successful signed event is the only authority that marks payment/order success. Definite failures restore the cart; later failure events cannot regress a successful payment.

## Application interfaces

```ts
interface TenantResolver {
  resolve(input: { host: string; userId?: string; kioskCredential?: string }): Promise<TenantContext>;
}

interface PlaceSearchProvider {
  search(query: string, options: { proximity?: [number, number]; signal?: AbortSignal }): Promise<PlaceResult[]>;
  reverse(latitude: number, longitude: number): Promise<PlaceResult | null>;
}

interface PaymentGateway {
  createCheckout(input: CreateCheckoutGatewayInput): Promise<CheckoutGatewayResult>;
  expireCheckoutSession(providerSessionId: string): Promise<void>;
}

interface ProductionExporter {
  generate(snapshot: ApprovedDesignSnapshot, target: ExportTarget): Promise<GeneratedFile>;
}

interface StorefrontCatalogProvider {
  authorize(input: StorefrontAuthorizationInput): Promise<StorefrontAuthorizationResult>;
  listProducts(input: StorefrontProductQuery): Promise<StorefrontProductPage>;
  getProducts(input: StorefrontProductSelection): Promise<NormalizedStorefrontProduct[]>;
  verifyWebhook(input: StorefrontWebhookInput): Promise<VerifiedStorefrontEvent>;
}
```

Interfaces live with the application/domain consumer; Stripe/Mapbox/Supabase implementations live under `lib/integrations`.

## Sprint 2 guest-project contract

- `tenantId` is not accepted by the browser schema. The repository receives the tenant resolved from `PUBLIC_TENANT_SLUG` on the server.
- The cookie contains a 256-bit random token; PostgreSQL stores only its HMAC-SHA-256 hash and expiry.
- Reads and writes scope by project ID, tenant ID, guest session ID, and non-deleted state.
- Mutations return `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- Updates require `expectedVersion`; the database update predicate performs the concurrency check atomically.
- Mapbox responses are normalized before reaching the browser. Missing Mapbox configuration yields an honest 503 while manual coordinates remain usable.

## Sprint 3 design and identity contract

- Browser personalization is a request, not production authority. The server loads the tenant-scoped template and product engraving area, validates the strict fields, and rebuilds the document in deterministic millimeter space.
- Save replaces normalized `DesignElement` rows and marks a project ready only when the canonical document fits the safe area.
- Approval requires optimistic `expectedVersion` plus three explicit customer confirmations. It recomputes geometry, increments the project version, stores an immutable approval snapshot, locks the live project, and writes `DESIGN_APPROVED` to the audit log.
- A client with unsaved preview edits cannot invoke approval or duplicate through the UI; the server still approves only the last saved version.
- Claiming requires both a server-validated Supabase user and the original opaque guest session. It clears guest ownership for that project and writes `DESIGN_CLAIMED`.
- Supabase session cookies are refreshed by `proxy.ts`; authorization always uses `auth.getUser()` rather than trusting a decoded browser token.

## Sprint 4 commerce contract

- Cart/order cookies contain separate random opaque tokens; only HMAC hashes are persisted. Authentication may claim/merge a matching guest cart, but never transfers unrelated ownership.
- The browser submits only project identity, quantity, email, fulfillment choice, idempotency key, and expected version. Tenant, eligibility, currency, unit price, subtotal, and total are server-derived.
- Checkout creation transactionally revalidates approved snapshots and current catalog pricing, creates one pending order/payment, copies the immutable snapshot to each order item, and moves the cart to `CHECKOUT_PENDING`.
- A stable provider idempotency key is derived from the internal payment ID. Ambiguous provider failures keep the aggregate pending for a safe retry; definite failures recover it.
- The success return page polls owner-scoped application state. Query parameters and Stripe redirects never mark an order paid.

## Sprint 5 production contract

- A successful verified payment reducer idempotently creates one production job per paid order item and advances the order to `READY_FOR_PRODUCTION`; replay cannot duplicate jobs or regress later order state.
- Staff authorization validates the Supabase user with `auth.getUser()`, synchronizes the application identity, loads an active membership for the server-resolved tenant, and checks an exact capability. User metadata is never role authority.
- Production reads include the trusted tenant ID in repository predicates. Mutations additionally require the current job version and a domain-allowed transition.
- The export use case loads and validates the immutable `OrderItem.designSnapshot`; it never accepts a live canvas, browser SVG, or editable project as production input.
- SVG bytes are allowlist-built, SHA-256 hashed, and stored once at a server-built tenant/job/version path. Repeated idempotency returns the same database record.
- Downloads repeat tenant/capability checks, load from private Storage using a server-only credential, verify byte length and checksum, and write an audit record.
- QC pass requires all checks; QC failure requires an operator reason. Completion occurs only from `PASSED`.

## Rate-limit dimensions

- Search: anonymous IP hash + tenant, then user/device when known
- Guest token: token hash + IP hash, strict failure budget
- Design save: guest/user + project
- Checkout: cart + actor + tenant
- Export: tenant + operator + job
- Webhook: provider endpoint plus signature verification; no generic browser CSRF assumptions

## Logging and analytics

Allowed: request ID, route, method, status, latency, tenant ID, actor ID, aggregate opaque ID, provider event type/ID, error code. Forbidden: raw address/coordinates, email/phone, guest tokens, cookies, authorization headers, webhook secret/signature, full provider payload, canvas text, SVG bytes.

Embedded session-bootstrap rejection logs contain only a fixed error code and a low-cardinality verification category (format, header, claims, signature, audience, destination, issuer, expiry, future time, or lifetime). No claim value, token, secret, request URL, or authorization header is logged. The public 401 response retains only the existing generic code; diagnostic categories are server-only and do not change the checks or accepted token format.
