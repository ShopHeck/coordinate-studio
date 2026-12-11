# Database design

The canonical schema is [`prisma/schema.prisma`](../../prisma/schema.prisma). PostgreSQL is the system of record. Supabase supplies hosting and identity, while Prisma owns application queries and migrations.

## Design conventions

- UUID primary keys align with Supabase identity and avoid guessable sequential public IDs.
- Every tenant-owned aggregate stores `tenantId` directly for explicit scoping and indexes.
- Money is integer cents plus ISO currency; physical values are decimal millimeters.
- Coordinates use `Decimal(10,7)` and are never floats in persisted records.
- Important searchable fields are columns; flexible brand/canvas/provider metadata may use JSON.
- `createdAt` and `updatedAt` exist on mutable business records.
- Soft deletion is used for tenants, users, products, templates, and design projects where history matters.
- Paid order-item design snapshots are immutable and self-contained enough for production/reconciliation.
- Webhook provider IDs, guest token hashes, order access tokens, SKUs, tenant slugs, and scoped template versions have unique constraints.

## Aggregate map

| Aggregate | Root | Important children/references |
| --- | --- | --- |
| Tenant | `Tenant` | memberships, locations, settings, subscription, feature flags |
| Catalog | `Product` | variants, materials, mockups, engraving areas, template links |
| Storefront | `StorefrontConnection` | Shopify product/variant links, immutable media assets, sync runs |
| Render calibration | `ProductRenderProfile` | variant, immutable source asset, bounded transform/mask/material treatment, approval version |
| Design | `DesignProject` | elements, template version, location, variant, guest/owner access |
| Guest access | `GuestSession` | tenant, HMAC token hash, expiry, last-seen time, projects |
| Cart | `Cart` | items with price snapshot and approved design reference |
| Order | `Order` | items with immutable design snapshot, payments, production jobs |
| Production | `ProductionJob` | files, operator, machine profile, timing, QC |
| Kiosk | `KioskSession` | tenant/location/device, cart, expiry, pickup identity |

## Tenant enforcement

All repositories receive a trusted `TenantContext`. The default query shape includes `tenantId`; resource lookup by ID alone is prohibited for tenant data. Composite unique keys prevent cross-tenant naming collisions while permitting the same SKU/slug in different businesses. High-risk authorization tests attempt cross-tenant reads and writes for every aggregate.

Sprint 4 enables RLS on all application tables and revokes table privileges from Supabase's `anon` and `authenticated` roles when those roles exist. The modular monolith continues to query through a trusted server connection and mandatory tenant-scoped repositories; no browser database access is part of the application contract. Before introducing direct Supabase Data API access, add and test explicit policies rather than granting browser roles broad table privileges.

## Migration policy

1. Edit `schema.prisma` and update the database contract document.
2. Run `npm run db:format` and `npm run db:validate`.
3. Generate a named migration against a disposable/staging database.
4. Review SQL for locks, table rewrites, data loss, missing indexes, and constraint timing.
5. Test forward migration from the previous release snapshot.
6. Use expand/migrate/contract for incompatible production changes.
7. Never edit an already-applied migration.

### Applying migrations on deploy (December 11, 2026)

Production deployments apply migrations themselves. Vercel runs the `vercel-build` script (`scripts/vercel-build.mjs`) instead of `build`: when `VERCEL_ENV=production` it runs `prisma migrate deploy` with the environment's `DIRECT_URL` (falling back to `DATABASE_URL`) before `prisma generate && next build`. Preview deployments skip migrations unless that environment sets `MIGRATE_ON_BUILD=1` (for a staging environment with its own database); `MIGRATE_ON_BUILD=0` turns them off for production. The script refuses to migrate through Supabase's transaction pooler (port 6543), which cannot hold Prisma's migration lock. A failed migration fails the build, and Vercel keeps serving the previous deployment. Because the migration runs before the new code is live, every migration must stay compatible with the code already deployed (expand first, contract in a later release). Nobody needs a local copy of production database secrets to release.

## Seed behavior

The seed is repeatable and creates one demo tenant, matte-black bar pendant, material, variant, 38 × 8 mm engraving area, six required template records, an SVG-only UV laser profile, and an operator-reviewed material preset. It does not create fake paid orders or provider objects. Optional `SEED_STAFF_USER_ID`, `SEED_STAFF_EMAIL`, and `SEED_STAFF_ROLE` values may grant membership only to an existing real Supabase Auth user.

## Sprint 2 migration and constraints

The reviewed initial migration is `prisma/migrations/20260716222000_sprint2_initial/migration.sql`. It was applied from empty to PostgreSQL 17 and the repeatable seed was run successfully. Manual check constraints cover nonnegative money, quantities, and durations; valid latitude/longitude; positive engraving dimensions; margins inside their area; future guest-session expiry; cart quantity and unit price; order totals; and inventory bounds.

Guest sessions are separate records rather than a token column on `DesignProject`, so one browser session can own multiple drafts without weakening project-level ownership checks. Raw tokens never enter the database or logs.

Before customer import, add a reviewed case-insensitive normalization strategy for email and tenant slug fields. Before production deployment, point `DATABASE_URL` at Supabase's supported pooled PostgreSQL endpoint and rerun migration/status checks in staging.

## Sprint 3 approval snapshot

`20260717152000_sprint3_design_approval` adds `approvedVersion`, `approvedSnapshot`, and `archivedAt` to `DesignProject`, plus an account-listing index. A check constraint requires approval time, positive approval version, and snapshot to be either all present or all absent.

The approved snapshot contains the exact tenant, variant, template version, normalized location, engraving-area dimensions/margins, validated personalization, and server-built document. Approved projects are locked in repository mutations. Sprint 4 copies this value into the order item rather than dereferencing editable project state during payment or production.

## Sprint 4 commerce migrations

`20260717153900_sprint4_cart_status` adds the separately committed `CHECKOUT_PENDING` enum value so PostgreSQL never uses a new enum member unsafely in the same transaction. `20260717154000_sprint4_commerce` adds optimistic versions to carts/orders/payments, checkout timing and URL/expiry fields, a unique internal checkout idempotency key, owner-access indexes, checkout-state consistency checks, and the RLS/revocation defense described above.

Checkout first copies the approved `DesignProject.approvedSnapshot` into `OrderItem.designSnapshot` and creates a pending `Payment`; only a verified provider event advances those records. A unique `(provider, externalId)` webhook key provides delivery deduplication. Provider IDs and event summaries are stored, but the webhook table does not retain customer email, address, coordinates, personalization, raw payload, or signature.

## Sprint 5 production migration

`20260717223234_sprint5_production_workflow` adds an optimistic `version` plus transition/QC timestamps to `ProductionJob`. `ProductionFile` gains a unique UUID idempotency key, explicit `PENDING`/`READY`/`FAILED` lifecycle, private bucket/path metadata, stored/failed timestamps, and a safe failure code.

Database checks require positive job/file versions, nonnegative durations and byte sizes, a 64-character lowercase SHA-256 value, private tenant/job storage paths, and lifecycle timestamps consistent with file status. The `(orderItemId)` uniqueness rule remains the database backstop for exactly one production job per paid item.

A verified successful payment promotes paid items idempotently. The repository calculates estimated duration from product setup/engraving fields, creates missing jobs with `skipDuplicates`, and advances only eligible paid orders to `READY_FOR_PRODUCTION`. Later active/completed order states cannot be regressed by a webhook replay.

Every production query includes trusted `tenantId`. Job transitions update by `(id, tenantId, current status, expected version)` within a serializable transaction. Production file metadata reserves a version/idempotency record before bytes are uploaded, then changes to `READY` only after private Storage succeeds.

## Sprint 6 Shopify migrations

`20260718153923_sprint6_shopify_storefront` adds tenant-scoped connections, product/variant mappings, immutable source-media versions, render profiles, and idempotent sync runs. Tokens are ciphertext columns rather than JSON; money and production geometry remain local typed fields. The migration enables RLS, revokes browser-role table access, adds lifecycle and version checks, and indexes tenant/status/provider lookups.

`20260718160643_sprint6_shopify_shop_ownership` makes `(provider, shopDomain)` unique. Shopify webhooks arrive with a verified permanent shop domain before tenant context exists, so a shop must resolve to exactly one Coordinate Studio tenant. All subsequent reads/mutations still include that server-derived tenant ID.

## Shopify public-app persistence

`20260718190000_sprint7_shopify_embedded_identity` makes application user email optional and adds `StorefrontMerchantIdentity`. A verified `(shopDomain, externalUserId)` now resolves one tenant/user membership without treating email or browser input as identity authority. The table is RLS-enabled, unavailable to browser database roles, and indexed for tenant/user activity. The migration is applied to the hosted development database; the database smoke test confirms table presence, RLS, revoked `anon`/`authenticated` data privileges, and optional user email. Both live Shopify development stores have one active verified identity and minimum-scope connection on distinct tenants. Corrected uninstall processing clears credential ciphertext/scopes, reinstall exchanges a fresh credential on the eligible original tenant, and actor/repository checks deny cross-tenant connection reads.

## Shopify Sprint 8 calibration persistence

Sprint 8 requires no new migration. It activates the existing `EngravingArea`, `ProductTemplate`, `StorefrontMediaAsset`, and `ProductRenderProfile` structures rather than introducing a parallel calibration store. Important searchable dimensions/material/template relationships remain typed columns/relations; only the allowlisted presentation transform is JSON.

- First embedded bootstrap idempotently provisions six starter materials and six active design templates for a new Shopify tenant. Existing tenant-authored rows are not overwritten. Since December 11, 2026 each starter is seeded once per slug (any version or status), so edited or archived starters are never recreated.
- `DesignTemplate.canvasDefinition` holds a schema version 3 template definition (lines, optional mark, field rules, fonts, minimum text height) validated by `templateDefinitionSchema`. Older version 2 rows resolve to their built-in layout at read time. Merchant edits bump `version` under an optimistic check; archiving sets `status = ARCHIVED` and removes the template's product links. No migration is required.
- Variant calibration upserts one physical engraving area, assigns the tenant-owned material/templates, and records a versioned render profile against one immutable ready media asset.
- Expected `updatedAt` values prevent silent concurrent calibration writes.
- Approving a profile records actor/time and supersedes the prior approved version.
- Editing approved or active configuration returns the local product to draft review.
- Publishing performs a fresh tenant-scoped readiness query and cannot be requested through a client-supplied tenant, status, or readiness result.
- Historical approved profiles, design snapshots, and order snapshots are preserved when a product is unpublished or a provider image changes.

The hosted Sprint 8 smoke test verifies these calibration tables have RLS enabled, `anon`/`authenticated` data privileges revoked, both live merchant tenants have their starter kit, and no imported active product bypasses material/geometry/approved-media gates.

## Additional engraving areas (December 11, 2026)

Migration `20261211200000_additional_engraving_areas` adds three columns to `EngravingArea`:

- `position` (integer, default 0, CHECK 0–3). Position 0 is the main area; 1–3 are extra areas. Every primary-area query filters `position = 0`.
- `designTemplateId` (nullable UUID, FK to `DesignTemplate`, `ON DELETE SET NULL`). Extra areas name their own text-only template.
- `required` (boolean, default false).

A CHECK constraint keeps the main area plain: position 0 rows have no template and are never `required`. The single `productVariantId` index is replaced by `(productVariantId, position)` plus a `designTemplateId` index. Calibration upserts extra areas by position, keeping their ids, and deletes positions the merchant removed. Existing rows default to position 0, so nothing needs backfilling. Approved snapshots copy each area's geometry and template, so later calibration edits never change an order.

## Personalization fee (December 11, 2026)

- `StorefrontOrderIssueCode` gains `PERSONALIZATION_FEE_MISSING` (migration `20261211180000_personalization_fee_issue`). Unlike other codes it does not block production; it asks the operator to collect an unpaid fee.
- Fee settings reuse `FeatureFlag` under key `shopify-personalization-fee` (tenant-scoped, unique per tenant). The `config` JSON is strict (`personalizationFeeConfigSchema`): schema version, bound `connectionId`, Shopify product/variant GIDs, titles, decimal price string, and currency as read from Shopify. A config bound to another connection reads as absent. Every set/clear writes an `AuditLog` row.
- The approved snapshot's `storefrontBinding` may carry `personalizationFee.externalVariantId`; snapshots stay strict and immutable.
- `npm run test:personalization-fee-db` exercises the fee repository and four order-ingest cases against a real database.

## Shopify Sprint 9 shopper sessions

`StorefrontDesignSession` is a typed, server-only bridge between a signed Shopify storefront request and an immutable `DesignProject`.

- The row binds one trusted tenant/connection, local product/variant, and matching Shopify product/variant GIDs.
- A 256-bit random access token is returned once; only its HMAC hash is stored.
- `STARTED` sessions expire after the configured short window and cannot outlive current publication/readiness checks.
- Approval requires three literal confirmations, recomputes the deterministic design, and atomically creates one approved design project plus immutable Shopify binding/media/profile/template snapshot.
- The generated `csd_…` reference is opaque and contains no coordinate, address, text, price, tenant, or project identifier.
- RLS is enabled and `anon`/`authenticated` table privileges are revoked; application server repositories are the only data boundary.

Public-app persistence stays typed rather than hiding business state in connection JSON:

| Change | Responsibility |
| --- | --- |
| `StorefrontMerchantIdentity` | Implemented in Shopify Sprint 7; verified Shopify shop/user mapping to application user/membership, never a browser role |
| `Order.source` plus storefront IDs | Implemented in Sprint 10; distinguishes direct Stripe orders from minimal Shopify paid orders without inventing customer email/address data |
| External order/line uniqueness | Implemented in Sprint 10; one `(connectionId, externalOrderId)` and one external line mapping prevent replay duplication |
| `OrderItem` storefront reference fields | Implemented in Sprint 10; preserves external line ID, opaque design reference, minimal provider projection, and immutable design snapshot |
| `StorefrontOrderIssue` | Implemented in Sprint 10; server-only review record for malformed, unknown, cross-store, mismatched, or invalid paid lines |
| Shopify subscription fields | Billing platform, shop/plan handle, status, period, and verified update source without assuming a Stripe customer ID |
| `BillingUsageEvent` | Tenant/subscription/meter/idempotency/value/disposition timestamps so one export can create at most one Shopify App Event |
| `PrivacyRequest` | Implemented locally; verified/deduplicated Shopify topic, hashed subject/resource references, 30-day due time, optimistic version, review/legal-hold/completion state, and non-PII evidence. RLS is enabled and browser-role privileges are revoked |

Direct Coordinate Studio checkout still requires customer email and its existing Stripe aggregate. A Shopify-sourced order must not use a fabricated email to satisfy that direct-commerce schema; the migration and domain rules must express the two sources explicitly.

`20260729200357_shopify_app_pricing_foundation` adds one subscription projection
per Shopify connection and an idempotent usage-event ledger keyed to
`(productionFileId, meterHandle)`. Both tables are tenant-owned, have RLS
enabled, and revoke all browser-role data privileges. Subscription redirects
are never stored as authority: only a successful Partner API
`activeSubscription` response can set `TRIALING` or `ACTIVE`. A returned plan
with zero or multiple recognized tier handles is stored as `SYNC_ERROR` and
grants no entitlement.

A successful Shopify-backed production-file commit creates the pending usage
event in the same PostgreSQL transaction that marks the file ready. Direct
orders create no Shopify usage event. Provider delivery remains a later durable
worker boundary; a browser action never creates or delivers usage.

`ShopifyUsageEvent.status = VOIDED` is the terminal reconciliation state for a
non-billable diagnostic or externally rejected event that must never be retried
or included in tenant usage totals. Voiding clears provider delivery identity,
records a safe failure code, and requires a matching audit-log entry.

`20260728205628_sprint10_shopify_paid_orders` commits the new provider-managed fulfillment enum value. `20260728210427_sprint10_shopify_paid_orders_data` adds the typed Shopify source, external identifiers, safe provider projections, review table, constraints, indexes, RLS, and browser-role revocation. The split is required because PostgreSQL cannot reference a newly added enum value from a check constraint until the enum change commits.

`20260801211500_shopify_provider_managed_totals` preserves exact local total
arithmetic for direct orders while allowing a Shopify order's provider-owned
total to differ from its subtotal. Coordinate Studio intentionally does not
copy Shopify tax, shipping, discount, duty, or buyer-address details merely to
reconstruct that arithmetic; Shopify remains authoritative and the safe
provider snapshot retains only the reviewed subtotal and total projection.

`20260729143000_compliance_privacy_foundation` adds the owner-only privacy
request queue. It intentionally stores no raw compliance body or customer
contact field. Requests that still need a merchant export, mirrored-media
purge, or production-snapshot retention decision remain open; a successful
webhook acknowledgement does not make them complete.

`20260729182246_durable_privacy_workers` adds `DurableJob`,
`PrivacyArtifact`, `RetainedOrderItemSummary`, and
`PrivacyRetentionMetric`. All are RLS-enabled and unavailable to browser
database roles. Atomic `SKIP LOCKED` claims, UUID leases, bounded attempts,
retry times, and unique idempotency keys make overlapping scheduler deliveries
safe. Export artifacts are private JSON objects with database-enforced bucket,
tenant/request path, checksum, byte-size, expiry, and lifecycle constraints.

`20260729183530_retained_order_boundary` adds `Order.retentionPurgedAt` and
updates the direct-order invariant. A live direct order still requires an
email. After the 180-day worker atomically creates typed non-sensitive line
summaries and deletes the complete immutable item/job aggregate, the retained
accounting order may have no customer contact fields. A check constraint
requires every retained order to be completed and fully redacted.
