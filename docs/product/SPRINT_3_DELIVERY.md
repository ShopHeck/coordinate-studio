# Sprint 3 delivery record

## Outcome

Sprint 3 completes the first production-aware design and approval loop. A guest can resume a location project, choose any compatible template, edit only allowlisted personalization fields, inspect an immediate proof and safe-area result, save a canonical version, explicitly approve it, duplicate it, archive it, and optionally claim it after Supabase sign-in.

The browser is never the production authority. Every save and approval reloads the tenant-scoped product area and published template, validates personalization, and deterministically rebuilds geometry on the server.

## Delivered

- Six seeded, data-backed templates: Minimal Coordinates, Coordinates with Date, Coordinates with Names, Compass Location, Heart Location, and Location and Short Message
- Strict Zod personalization schema with allowlisted typefaces, alignment, size, spacing, template, and text-length bounds
- Deterministic design document in decimal millimeters with safe-rectangle geometry and actionable warning codes
- Responsive React Konva proof with dashed safe margin, accessible text alternative, reduced-motion-compatible styling, and touch-sized controls
- Canonical design save that replaces normalized `DesignElement` records and advances the optimistic version
- Three-confirmation approval that recomputes geometry, freezes an immutable snapshot, locks the project, and audits the action
- Duplicate operation that never copies approval metadata and derives readiness from saved canonical safety
- Versioned archive operation with an explicit customer confirmation
- Dirty-preview guard preventing approval or duplication until the visible edits are saved
- Supabase SSR magic-link sign-in, callback exchange, session refresh proxy, validated server identity, local user synchronization, and explicit guest-to-user claim
- Tenant/owner-scoped account design listing and claim audit record
- Reviewed Prisma migration and a real PostgreSQL API journey test

## Acceptance evidence

Validated against PostgreSQL 17 with the checked-in migrations and repeatable seed:

- Persistent catalog returned one active demo product and six compatible templates.
- A guest created a project while an injected client `tenantId` was ignored.
- Saving a warning-free design advanced it to `READY_FOR_APPROVAL` with canonical canvas schema version 2.
- Missing approval confirmations returned 400.
- Full approval advanced the project to `APPROVED`, preserved a matching approved version/snapshot, and wrote `DESIGN_APPROVED`.
- Editing the approved project returned 423 `PROJECT_LOCKED`.
- Duplicate created a distinct, unapproved, editable aggregate.
- Oversized content saved as `DRAFT` with overflow warnings; approval returned 422.
- Claiming without a Supabase user returned 401.
- Archiving required the expected version.
- A different guest session received 404 for the original project.
- Unit, strict TypeScript, ESLint, Prisma validation/status/drift, server-render, production build, and Sprint 2 regression checks passed.

## External acceptance still required

The repository contains no production secrets and does not pretend that a provider account exists. After creating the intended Supabase project:

1. Add the project URL and anon key to the deployment environment.
2. Configure the site URL and allowed redirect URL ending in `/auth/callback`.
3. Send a magic link, return in the same guest browser, claim a project, and confirm it appears in `/account/designs`.
4. Verify sign-out and access from a second browser/device.
5. Review Supabase email rate limits and production email branding before beta.

## Known limitations carried forward

- Canvas text measurements are deterministic approximations; production text-to-path export and licensed-font metrics remain Sprint 5 work.
- The proof is a production-area composition, not a photorealistic product mockup.
- Identity email delivery is not live without user-supplied Supabase credentials.
- Rate limiting, CSP hardening, private object storage, and durable export jobs remain later hardening milestones.
- Cart, checkout, and orders are intentionally still route shells until Sprint 4.

## Sprint 4 entry point

Create a tenant-scoped cart whose server recalculates variant pricing and accepts only approved snapshots. Add Stripe test Checkout, signed/idempotent webhook reduction, immutable order items, and recoverable checkout state without allowing browser price or payment-return state to become authoritative.
