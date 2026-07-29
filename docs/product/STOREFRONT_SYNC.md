# Connected storefront product sync

**Status:** Shopify provider, embedded identity/lifecycle, self-service tenancy, Sprint 8 Storage-backed render-calibration/publication, and Sprint 9 Mapbox/manual shopper approval/cart are development-accepted; paid-order loop, billing, and compliance remain  
**Target milestone:** Sprint 6 tenant administration  
**First provider:** Shopify

## Outcome

A tenant owner connects a supported commerce storefront, chooses which products to offer in Coordinate Studio, and imports their products, variants, source imagery, and selected commercial fields. Coordinate Studio mirrors the exact approved source asset and combines it with a versioned per-variant render profile so the catalog, designer, cart, and approval proof show the same physical product.

Importing a storefront product does not make it production-ready. A product remains a draft until an authorized owner or designer configures its material, engraving dimensions, safe margins, compatible templates, and preview calibration.

## Meaning of 1:1 preview

For this product, **1:1 preview** means:

- The base product image is the same immutable asset version imported from the storefront.
- Every customer surface uses the same approved variant image and render profile.
- The engraving overlay is positioned by a deterministic, versioned transform calibrated against that image.
- The approved order stores the exact product asset version, render-profile version, and design snapshot used during customer approval.

It does not promise perfect monitor-to-material color matching or infer physical engraving geometry from a photograph. Those claims require physical calibration and production testing.

## Product invariants

- Storefront credentials are server-only and encrypted at rest; no provider secret reaches the browser.
- Tenant and actor identity are server-derived for connection, selection, sync, calibration, and publication.
- Provider IDs are unique only inside a trusted tenant connection and are never authorization facts.
- Imported price, inventory, title, media, and status are staged server inputs. The local published catalog remains checkout authority.
- New imports start as `DRAFT`; sync cannot silently publish a product or create an engraving area.
- Provider deletion archives or unlinks current catalog availability without deleting ordered history.
- Existing orders retain immutable product, price, image, render, and design snapshots.
- AI may suggest a render transform but cannot approve it or alter production geometry.

## Import and publication workflow

1. In the public target, an owner installs from Shopify and authenticates immediately through the embedded App Bridge/session-token flow without copying credentials. The current manual/standalone path is development-only.
2. Coordinate Studio requests the minimum read scopes needed for products, variants, media, and optionally inventory.
3. The owner selects products explicitly; connecting a store never imports its entire catalog by default.
4. A server job fetches normalized product, variant, media, and provider-version data.
5. Source images are validated, checksummed, and mirrored to a new immutable Storage path. Mutable provider URLs remain provenance, not the render source.
6. Products and variants are idempotently upserted as drafts through provider-link records.
7. The owner maps materials, chooses field-sync policy, defines millimeter dimensions and safe margins, and calibrates each distinct variant image.
8. A render-profile preview is generated and reviewed at desktop and mobile breakpoints.
9. Publication is allowed only when every active variant has production geometry, compatible templates, and an approved render profile.
10. Webhooks request incremental resync; a scheduled reconciliation repairs missed or reordered events.

The Sprint 8 implementation makes steps 7–9 functional in both the embedded Shopify studio and the standalone development dashboard. Saving an approved/published variant never mutates the approved profile in place: the repository creates or reuses a draft version and unpublishes the current product for review. Publication is a separate explicit action and recomputes all gates inside the tenant-scoped server repository.

## Render profile

Each visually distinct variant needs an approved render profile containing:

- Immutable source media asset ID and checksum
- Natural pixel width and height
- Engravable face transform or four-point polygon
- Clip/mask definition built from allowlisted primitives
- Overlay blend/color treatment for the material
- Occlusion layer references where chains, bezels, or hardware cross the engraving face
- Engraving area width and height in decimal millimeters
- Preview-safe inset and calibration notes
- Version, approval actor, approval time, and supersession link

The product renderer consumes this profile. It never accepts arbitrary customer CSS, HTML, SVG, masks, URLs, or transforms.

## Asset storage contract

Imported originals and approved render derivatives are mirrored by a trusted server process to versioned paths such as:

```text
storefront-products/{tenantId}/{connectionId}/{providerMediaId}/{sha256}.{extension}
```

- Uploads use `upsert: false`; a changed image produces a new checksum path and profile version.
- The importer allows only configured provider hosts, follows a bounded redirect policy, enforces timeouts and byte/pixel limits, validates declared and detected content type, and rejects active formats or unsanitized SVG.
- Supabase service credentials remain server-only. Browser clients receive only the application-authorized public or signed delivery URL required for display.
- Production and approved-customer snapshots reference immutable asset records, never a mutable storefront URL.

## Proposed persistent entities

| Entity | Responsibility |
| --- | --- |
| `StorefrontConnection` | Tenant-scoped provider identity, encrypted credential reference, scopes, status, and sync policy |
| `StorefrontProductLink` | Stable provider product ID to local product mapping and last provider version |
| `StorefrontVariantLink` | Stable provider variant ID to local variant mapping |
| `StorefrontMediaAsset` | Provider provenance, immutable Storage path, checksum, dimensions, content type, and version |
| `ProductRenderProfile` | Variant/media-specific approved engraving transform and material presentation |
| `StorefrontSyncRun` | Idempotency key, cursor, counts, disposition, errors, and timing |
| `StorefrontEvent` | Unique provider event ID, verified disposition, and replay-safe processing state |

Connections and link records are tenant-owned. Every query includes the trusted tenant ID. Shopify tokens are stored only as versioned AES-256-GCM ciphertext envelopes; the envelope key remains in the server secret manager and no credential is stored in ordinary JSON metadata.

## Provider adapter boundary

```ts
interface StorefrontCatalogProvider {
  authorize(input: StorefrontAuthorizationInput): Promise<StorefrontAuthorizationResult>;
  listProducts(input: StorefrontProductQuery): Promise<StorefrontProductPage>;
  getProducts(input: StorefrontProductSelection): Promise<NormalizedStorefrontProduct[]>;
  verifyWebhook(input: StorefrontWebhookInput): Promise<VerifiedStorefrontEvent>;
}
```

Provider implementations live in `lib/integrations/storefronts`. Normalization, sync policy, draft upserts, render-profile approval, and publication remain application/domain responsibilities.

## Field sync policy

Each connection declares a policy for title, description, price, inventory, variant status, and imagery:

- `MANUAL`: import once, then Coordinate Studio owns the field.
- `REVIEW`: provider changes create a reviewable draft diff.
- `MIRROR`: verified provider changes update the local draft/current field automatically where allowed.

Production geometry, templates, material presets, render calibration, local roles, and historical snapshots are always Coordinate Studio-owned and can never use `MIRROR`.

## Acceptance criteria

- An owner connects one supported storefront without exposing credentials to the browser.
- A Shopify-initiated launch verifies HMAC/freshness, survives Coordinate Studio sign-in, and returns the owner to the intended permanent shop.
- Cancelled or expired authorization provides an explicit retry/reconnect path and never exposes provider diagnostics or credentials.
- The product picker shows provider products without importing unselected items.
- Re-running an import does not duplicate products, variants, media assets, or events.
- The imported base image has the same checksum on catalog, selection, designer, and approval surfaces.
- Every published variant has an approved render profile whose source image and 38:8-or-configured physical surface agree.
- A provider image change creates a new immutable asset and blocks automatic render-profile replacement until reviewed.
- Customer approval and paid orders retain the asset/profile versions shown at approval.
- Cross-tenant product IDs, webhook events, and sync runs are denied.
- Provider outages leave the current published catalog usable and make retries idempotent.

Current live evidence proves mixed image/video catalogs normalize successfully, the two merchant tenants receive isolated starter materials/templates, and missing server Storage credentials leave imported media failed, calibration blocked, and publication disabled. After the credential was supplied through project-scoped Infisical Development, the same failed record retried idempotently and the checksum-addressed image → saved calibration → approved profile → publish → unpublish sequence passed. Sprint 9 reuses that exact asset/profile in signed shopper sessions; patched app version `coordinate-studio-sprint-9-1` passes Mapbox/manual location, schema-v2 immutable provider snapshots, real Shopify cart, mobile rendering, app-outage fallback, and cleanup. Paid-order identity remains a Sprint 10 acceptance item.

## Provider decision

Shopify is the first adapter. WooCommerce, Etsy, Squarespace, and custom stores remain separate future adapters rather than conditional branches inside the Shopify or catalog domains.
