# System architecture

## Recommended shape

Coordinate Studio begins as a **modular monolith** in one Next.js application with PostgreSQL as the transactional system of record. Domain modules own business rules; route handlers/server actions translate transport requests; repositories apply tenant filters; provider adapters isolate Supabase, Stripe, Mapbox, and storage.

This is deliberately not an early microservice system. Checkout, order creation, design snapshots, and job creation have transactional coupling, and one deployment keeps those invariants easier to observe and test. Background workers can be extracted around durable jobs after volume or runtime limits justify it.

```mermaid
flowchart LR
  Customer["Customer browser"] --> Web["Next.js web app"]
  Kiosk["Provisioned kiosk"] --> Web
  Operator["Operator browser"] --> Web

  Web --> Auth["Supabase Auth"]
  Web --> App["Application and domain modules"]
  App --> Repo["Tenant-scoped repositories"]
  Repo --> PG[("Supabase PostgreSQL")]
  App --> Stripe["Stripe adapter"]
  App --> Maps["Mapbox adapter"]
  App --> Files["Private object storage adapter"]
  Stripe --> Webhook["Verified idempotent webhook reducer"]
  Webhook --> PG
  App --> Jobs["Durable background job boundary"]
  Jobs --> Files
  Jobs --> PG
```

## Application layers

### Presentation

App Router pages, layouts, server components, client components, and shadcn-compatible UI primitives. Presentation owns interaction, accessibility, and display state, but not authoritative price, access, geometry, or workflow transitions.

### Transport

Route handlers and server actions authenticate, resolve trusted tenant context, parse Zod inputs, call one application use case, and map typed results to HTTP/UI responses. They do not build ad hoc database queries.

### Application

Use cases coordinate transactions and providers: `CreateDesignProject`, `ClaimGuestDesign`, `ApproveDesign`, `CreateCheckoutSession`, `ReduceStripeEvent`, `GenerateProductionExport`, and `TransitionProductionJob`.

### Domain

Pure rules for coordinate formatting, template slots, safe-area geometry, pricing inputs, design approval, order/job state machines, SVG construction, and permissions. Domain functions are deterministic and provider-free.

### Infrastructure

Prisma repositories and adapters for Supabase Auth/Storage, Stripe, Mapbox, logging, rate limits, queues, email, and analytics. Adapters implement interfaces owned by application/domain code.

## Bounded modules

| Module | Owns | Must not own |
| --- | --- | --- |
| Identity | Supabase identity mapping, sessions, guest tokens | Tenant role policy or business data |
| Tenancy | tenant resolution, membership, roles, brand/location settings | Checkout or canvas state |
| Catalog | products, variants, materials, areas, mockups, approved render profiles, storefront source mappings, inventory availability | Customer design content or provider credentials |
| Design | projects, elements, templates, formats, approval versions | Payment or production state |
| Commerce | carts, server pricing, orders, payments, fulfillment selection | SVG generation |
| Production | jobs, exports, machine/material presets, QC, timing | Payment authorization |
| Kiosk | device/session lifecycle and customer handoff | Staff authorization |
| Platform | subscriptions, privacy requests/retention, feature flags, audit log, operational tooling | Tenant-specific production rules |

Cross-module references use IDs and application services. No module reaches through another module’s transport layer.

## Tenant resolution and authorization

1. Resolve tenant from a trusted host mapping, kiosk device record, or authenticated route context.
2. Resolve the Supabase user on the server.
3. Load active tenant membership for staff routes.
4. Check capability and resource scope before repository access.
5. Repository queries always include the resolved tenant ID.
6. Sensitive mutations write `AuditLog` in the same transaction where practical.

Client-provided tenant IDs can be correlation hints but never authorization facts. Tenant ownership is denormalized onto high-value records to make scoping explicit and indexable. Foreign keys and repository filters provide the baseline. Sprint 4 also enables RLS and removes browser-role table grants; direct Data API policies remain intentionally absent until a specific browser access contract is designed and tested.

## Authentication model

- Public catalog and designer start are anonymous.
- Supabase SSR cookie sessions identify signed-in customers and staff.
- Guest design/cart/order links use random opaque tokens; only hashes are stored.
- Claiming a guest design requires the matching guest session, clears that project's guest ownership, records the user, and audits the transfer.
- Kiosk devices use separately provisioned, rotatable credentials scoped to tenant and location; they are not customer sessions.
- Dashboard routes require active membership plus role capability on every server read/mutation.

## Core consistency boundary

The payment event reducer uses a single PostgreSQL transaction to:

1. Insert a unique `WebhookEvent` by provider event ID.
2. Lock/load the checkout/payment/order aggregate.
3. Apply an allowlisted state transition.
4. Confirm that checkout already froze the approved order-item design snapshots.
5. Mark cart/design/order/payment state successful and idempotently create missing production jobs from immutable order items.
6. Advance only eligible paid orders to `READY_FOR_PRODUCTION` without regressing later workflow state.
7. Mark the event processed and commit.

Duplicate events detect the unique record and return the stored outcome. Events received out of order are reduced against the current aggregate and cannot regress a terminal state.

Shopify compliance events use the same verified/deduplicated pattern but never
persist their raw payload. The reducer cross-checks the signed header shop
against the body, derives the tenant from the permanent connection, hashes
customer/order references, sets the 30-day deadline, and exposes only
owner-authorized review transitions. Credential/identity erasure is immediate;
merchant export, mirrored-media purge, or immutable-snapshot review stays
explicitly open until confirmed.

## Design and export consistency

```mermaid
sequenceDiagram
  participant C as Customer
  participant D as Design service
  participant DB as PostgreSQL
  participant P as Payment reducer
  participant E as Production service
  participant S as Private Storage

  C->>D: Approve design version N
  D->>DB: Rebuild geometry and freeze approved snapshot N
  P->>DB: Create paid order item with immutable snapshot N
  P->>DB: Idempotently create versioned production job
  E->>DB: Load paid item snapshot N by tenant/job
  E->>E: Build allowlisted SVG and checksum
  E->>DB: Reserve idempotent ProductionFile version
  E->>S: Immutable private upload (upsert false)
  E->>DB: Mark file ready
```

The production service never reads an editable live canvas as the production authority. It consumes the order-item snapshot, validates the exact snapshot schema, builds only allowlisted elements, and hashes the final bytes before private storage. Storage success never advances the production state by itself; operators retain explicit state and QC control.

## Provider boundaries

### Supabase

- Auth: identity and server sessions
- PostgreSQL: transactional state through Prisma
- Storage: private mockups, proofs, exports, and upload quarantine
- Do not use browser Supabase calls for privileged tenant or production mutations.

### Stripe

- Hosted Checkout first
- Server creates sessions from recalculated cart totals
- Raw webhook body and signature required
- Provider IDs are unique and idempotency keys are used for outbound writes
- Webhooks are the payment authority, not the browser return URL

### Mapbox

- Browser map receives only the public token restricted by origin
- Search is proxied where quota protection and response normalization are needed
- Secret token stays server-side
- A circuit-breaker-style fallback enables manual coordinates

### Object storage

- Public product imagery may use public/cached URLs
- Storefront originals are fetched by a trusted server importer, validated, checksummed, and written to new immutable versioned paths with `upsert: false`; provider URLs are provenance rather than approval-time render authority.
- Approved render profiles reference one immutable media record and are versioned when the source image or calibration changes.
- Proofs, customer uploads, and production files remain private
- Production files are streamed through an authorized application download after size/checksum verification; public URLs are never used
- Metadata and checksums live in PostgreSQL; bytes live in storage

### Connected storefronts

- A provider adapter owns authorization, minimum read scopes, product pagination, normalization inputs, webhook verification, and rate-limit behavior.
- Application use cases own explicit product selection, tenant-scoped draft upserts, field-sync policy, immutable media mirroring, review, and publication.
- Provider changes cannot directly publish catalog records or modify production geometry, render calibration, pricing authority at checkout, or historical snapshots.
- Webhook events are uniquely recorded and replay-safe; scheduled reconciliation repairs missing or reordered events.
- Shopify is the first provider. The implemented development foundation uses GraphQL Admin API `2026-07`, standalone authorization-code OAuth, expiring offline tokens encrypted with a server-held envelope key, permanent shop-domain ownership, immutable Supabase media paths, and verified raw-body product webhooks. The public App Store target in ADR 0002 moves merchant setup into an embedded App Bridge/session-token boundary with token exchange, a theme app extension, Shopify checkout/order authority, Shopify App Pricing, and compliance workflows. Provider-neutral contracts remain in `docs/product/STOREFRONT_SYNC.md`.

## Background work

### Layout and typography contract

Design documents use schema version 2 (`lib/domain/design/layout.ts`). Every template is laid out relative to the calibrated safe area (base size solved from safe height and width, then scaled by the shopper's size choice), so one template serves a 25 mm pendant and a 300 mm board. Text is measured and drawn from bundled SIL OFL outline fonts (`lib/domain/typography/fonts/`, font set `cs-fonts-2026-12`): the storefront preview, hosted designer, approval validation, and production export share one glyph source and one renderer, and production SVG contains vector paths rather than live text. Templates are data (`TemplateDefinition`, see `docs/engineering/SHOPIFY.md` → "Merchant-editable design templates"), so the engine has no per-template code. Layout blocks approval for text outside the safe area, text below the template's minimum height (default `MIN_ENGRAVING_TEXT_MM`), missing required personalization, text over the template's character limit, a font the template does not offer, and characters the font cannot cut. Approved version 1 documents keep their original live-text export. A future font change must ship as a new font set; existing font sets stay available so approved documents always reproduce exactly. A variant may have up to three extra text-only engraving areas; each is laid out by the same engine into its own document, stored in the snapshot's `additionalAreas`, and exported side by side in the same production SVG (see `docs/engineering/SHOPIFY.md` → "Additional engraving areas").

Sprint 5 performs the small deterministic SVG export synchronously behind an idempotent file reservation. Before production scale, a durable queue should own retries, high-resolution proofs, mockup rendering, virus scanning, and delivery email. A durable task needs an idempotency key, attempt count, timeout, result pointer, and dead-letter/repair path.

## Security controls

- Zod at HTTP/provider boundaries; Prisma/database constraints as final enforcement
- Server-derived tenant, role, price, status, and ownership
- PostgreSQL-backed fixed-window rate limits differentiated by tenant, verified
  Shopify shop, and HMAC-hashed network source; raw addresses are not stored
- CSP restricting scripts, frames, images, fonts, and connections to required origins
- `X-Content-Type-Options: nosniff` on generated files
- Allowlist-built SVG only; no user markup, external hrefs, events, scripts, filters, or foreign objects
- Redacted structured logs with request/event correlation IDs
- Secret storage in environment/provider controls only
- Audit events for role, catalog publication, order remediation, export, and job-state changes

## Deployment topology

Current production:

- Vercel Next.js deployment at `https://studio.ourcoordinates.com`, including
  the authenticated daily privacy-worker schedule
- Supabase: PostgreSQL, Auth, private Storage
- Stripe: payments/subscriptions/webhooks
- Mapbox: geocoding/map tiles
- Durable queue/worker: selected before export/path conversion goes live
- Error/trace provider: selected before beta

The Vinext/Cloudflare build remains a compatibility target, not the current
production database path. Preview builds render public UI without credentials.
The catalog uses an explicitly labeled in-memory preview only outside
production; design persistence fails closed until PostgreSQL is configured.
Prisma clients remain request-scoped so a future Worker deployment does not
reuse TCP I/O across request contexts.

## Observability

Every request should eventually carry a request ID; payment events, orders, and production jobs additionally carry provider/business IDs. Track latency/error rate by route/use case/provider, queue depth/age, webhook delay, export failures, stale job transitions, and cross-tenant authorization denials. Never attach raw coordinates or customer personalization to traces.

## Failure behavior

| Failure | Customer/operator behavior |
| --- | --- |
| Mapbox unavailable | Manual coordinates remain available; project can save with a warning |
| Stripe session creation fails | Cart stays active; retry is safe with idempotency key |
| Webhook delayed | Confirmation shows payment processing; reconciliation job repairs |
| Export generation fails | Job stays in review; no state advancement; operator sees actionable error |
| Storage unavailable | File metadata is not marked ready; retry via durable job |
| Concurrent job edits | Expected-version mismatch prompts a refresh |
| Auth expired | Protected mutation fails closed and returns to sign-in without losing local draft |

## Testing architecture

- Unit: coordinates, geometry, state transitions, pricing, permissions, SVG escaping
- Contract: Mapbox/Stripe/Supabase adapters against recorded or provider test fixtures
- Integration: Prisma repositories against isolated PostgreSQL schemas
- Security: tenant cross-ID tests, role matrix, guest-token rotation, SVG payload corpus
- End-to-end: guest/authenticated/kiosk customer journeys and operator production flow
- Migration: apply from empty and prior snapshot; verify critical indexes/constraints
- Visual/accessibility: key viewports and automated accessibility checks backed by manual keyboard/screen-reader review
