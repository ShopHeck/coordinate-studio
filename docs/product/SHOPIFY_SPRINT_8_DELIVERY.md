# Shopify Sprint 8 delivery record

**Date:** 2026-07-28  
**Status:** Complete and development-accepted

## Outcome

Coordinate Studio now gives a verified Shopify merchant a tenant-scoped product setup studio inside Shopify Admin. A merchant can select source products, import them only as drafts, configure each active variant against the immutable source image, assign a material and compatible templates, define physical dimensions and safe margins, approve a versioned render profile, and explicitly publish or unpublish the product.

The public catalog remains fail closed. Import, synchronization, client state, and Shopify product changes cannot publish a product. Only the server-side publication reducer can do so after every active variant passes all deterministic gates.

## Delivered

- Embedded and standalone product-management requests share one dual-auth boundary:
  - App Bridge requests use a newly issued Shopify session token.
  - Dashboard requests use the existing Supabase staff session.
  - Both return a server-derived `StaffActor`; neither accepts tenant or role authority from the browser.
- Shopify catalog normalization accepts mixed media collections and ignores unsupported video/model nodes rather than rejecting the product response.
- New Shopify workspaces receive an idempotent starter kit of six materials and six active templates without overwriting tenant-authored records.
- The embedded product studio supports source search, selected draft import, calibration workspace loading, and explicit save/approve/publish actions.
- The dashboard product page retains its standalone development connector and adds the same functional calibration studio.
- Per-variant calibration includes:
  - immutable source-asset selection;
  - material assignment;
  - physical width/height in millimeters;
  - four safe margins;
  - bounded left/top/width/height/rotation registration;
  - compatible template assignment;
  - calibration notes;
  - optimistic conflict detection.
- Approval records actor/time, supersedes the previous approved profile, and requires a ready immutable asset, valid geometry, material, active template, and allowlisted transform.
- Editing an approved or published calibration creates/reuses a draft version and returns an active product to draft review.
- Publication requires an active Shopify link, at least one active variant, active templates, material and valid geometry for every active variant, and an approved render profile backed by ready immutable media.
- Unpublishing preserves historical design and order snapshots.
- The merchant UI uses the actual imported product asset as the preview base. The registration overlay is deterministic and numeric controls remain available for keyboard/touch users.
- Customer and kiosk controls retain the existing 44px target, focus, contrast, and reduced-motion requirements.

## Routes

| Route | Purpose |
| --- | --- |
| `GET /api/v1/storefront/calibration` | Load the tenant-scoped product, variant, material, template, media, profile, and readiness workspace |
| `PATCH /api/v1/storefront/render-profiles/[variantId]` | Save version-checked geometry, material, templates, source asset, transform, and notes |
| `POST /api/v1/storefront/render-profiles/[variantId]/approve` | Approve the exact draft profile after recomputing all gates |
| `PATCH /api/v1/storefront/products/[productId]/publication` | Explicitly publish or unpublish after server-side readiness evaluation |

## Persistence

Sprint 8 intentionally adds no schema migration. It activates the existing Sprint 6 `EngravingArea`, `StorefrontMediaAsset`, `ProductRenderProfile`, product-template, and provider-link structures. Tenant-scoped application queries remain the authority; the hosted development database confirms RLS is enabled and `anon`/`authenticated` data privileges are revoked on the calibration tables.

## Acceptance evidence

- TypeScript, ESLint, Vitest, rendered-route/security tests, Prisma validation, and production builds are part of the repository quality gate.
- Domain tests reject unsafe margins, out-of-bounds transforms, and incomplete publication.
- Shopify mixed-media coverage proves an image is retained while a non-image media node is ignored.
- Embedded App Bridge catalog browse succeeds for a live product containing video media.
- Both live development stores bootstrap separate workspaces and receive the starter material/template kit.
- The hosted-database Sprint 8 smoke test proves:
  - at least two Shopify merchant tenants;
  - starter materials and templates for each;
  - calibration-table RLS;
  - revoked browser-role data privileges;
  - zero active imported products that bypass readiness.
- A live import with missing server Storage credentials first created only an unpublished draft, marked media unavailable, blocked approval, and left publication disabled.
- `SUPABASE_SERVICE_ROLE_KEY` was then added to the project-scoped Infisical Development environment without displaying or committing it; runtime-only injection was verified.
- The failed media record retried idempotently, mirrored the immutable Shopify source image, and exposed its checksum/version to the calibration studio.
- The saved persisted geometry record passed the corrected strict server-record schema, while browser input remained strict and rejected server-only IDs.
- The exact profile was approved, publication succeeded, and unpublication returned the sample product to draft while preserving the approved immutable render.

## Completed live acceptance

The development acceptance sequence is complete:

1. The server credential is stored only in project-scoped Infisical Development and injected into the application process at runtime.
2. Retrying the existing development import created one ready checksum-addressed source asset.
3. The merchant selected a material/template, defined millimeter geometry and safe margins, retained a bounded overlay, and recorded non-production calibration notes.
4. Server approval stored the exact actor/profile/media version and enabled publication.
5. Explicit publication changed the local catalog product to active only after every server gate passed.
6. Explicit unpublication restored draft status without removing the approved render profile.
7. The development sample remains unpublished after acceptance.

The same asset/profile must still be proven on the Shopify shopper block and paid-order production snapshot in Sprints 9–10. Do not reveal, commit, or place the Storage credential in a browser-exposed variable.
