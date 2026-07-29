# Sprint 2 delivery record

## Outcome

Sprint 2 completes the catalog and location vertical slice. A public visitor can choose the seeded product/variant, search or manually enter a meaningful location, refine the pin, choose one of six deterministic formats, save a guest draft, refresh, and resume or update it from the same browser session.

## Delivered

- Reviewed initial Prisma migration for the full Sprint 1 schema plus `GuestSession`
- Database check constraints for money, quantities, coordinates, dimensions, margins, expiry, totals, and inventory
- Repeatable demo tenant/product/material/variant/engraving-area/six-template seed
- Tenant-scoped public catalog repository and development-only preview fallback
- Debounced Mapbox forward search, proximity bias, reverse geocoding, request timeout, and normalized DTOs
- Lazy interactive map with click/drag pin plus an always-available numeric/nudge fallback
- Six coordinate formats with sign/hemisphere preservation and rounding carry behavior
- Opaque 256-bit guest token, HMAC-SHA-256 database hash, secure cookie policy, and expiry
- Guest project create/resume/update APIs with trusted server tenant resolution and optimistic versions
- Request-scoped Prisma lifecycle compatible with Cloudflare request I/O isolation
- Reusable API journey test and updated unit/render checks

## Acceptance evidence

Validated against PostgreSQL 17 from an empty database:

- Migration applied, `prisma migrate status` reported up to date, and the migration-directory diff reported no schema drift.
- Seed created the demo tenant and required catalog.
- Repeated catalog reads remained stable across Cloudflare worker request contexts.
- Create returned 201 and version 1; authenticated-by-cookie resume returned 200.
- Update returned version 2 and the expected DMS output.
- Replaying version 1 returned 409 `VERSION_CONFLICT`.
- Reading the project without the owner guest cookie returned 404.
- One guest session created multiple projects.
- A client-supplied fake tenant ID did not affect the server-resolved tenant.
- Credential-free production build rendered preview/manual mode without embedding local environment values.

## External setup still required

1. Create the production Supabase project and supply its pooled PostgreSQL URL.
2. Apply the checked-in migration and seed only the intended starter tenant/catalog.
3. Generate a production `SESSION_HASH_SECRET` with at least 32 random characters.
4. Create restricted public and server Mapbox tokens, then configure allowed origins and quotas.
5. Configure the deployment environment through the hosting provider; never commit `.env.local`.

Supabase authentication/guest claiming is Sprint 3. Stripe checkout is Sprint 4. No code in Sprint 2 presents either as complete.

## Sprint 3 entry point

Build the template-driven engraving document, Konva canvas, safe-area validation, approval version, Supabase sign-in, and guest-to-user project claiming on top of the versioned `DesignProject` boundary delivered here.
