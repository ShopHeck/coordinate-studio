# Coordinate Studio Product Requirements Document

**Document status:** Sprint 1 baseline  
**Product stage:** Pre-MVP foundation  
**Primary release target:** Coordinate Studio MVP  
**Owners:** Product, engineering, design, production operations

## 1. Executive summary

Coordinate Studio helps a customer turn a meaningful place into a personalized physical product and helps an engraving business turn the approved design into a reliable production job. The system combines a guided product designer, commerce, tenant-specific catalog administration, production-file generation, an operator queue, and a kiosk mode.

The first commercial wedge is coordinate-based jewelry and small metal gifts. The platform must be broader than a single storefront without forcing early complexity: the same catalog, project, order, and production models will power a direct-to-consumer experience, a SaaS workspace for engraving businesses, and touch-first kiosks.

The MVP succeeds when a customer can select one configured necklace, find a place, adjust exact coordinates, personalize a template, approve a safe-area-valid preview, pay in Stripe test mode, and create an operator-visible job whose approved design can be exported as a clean SVG.

## 2. Product principles

1. **Meaning before mechanics.** The customer is commemorating a memory, not operating vector software.
2. **The preview is a promise.** Spelling, coordinates, layout, dimensions, and the production snapshot must remain consistent from approval through export.
3. **Production stays deterministic.** AI may recommend; validated application logic owns price, geometry, output, and state changes.
4. **Tenant boundaries are product boundaries.** Cross-business data exposure is a release blocker.
5. **Guest creation should be effortless.** An account improves continuity but is not required to begin a design.
6. **Operators need clarity, not decoration.** Production views optimize scanability, exception handling, and an auditable state trail.
7. **Sensitive places deserve restraint.** Raw addresses and coordinates are minimized in logs, analytics, exports, and staff access.

## 3. Goals and non-goals

### MVP goals

- Deliver a polished mobile and desktop path from product selection through order confirmation.
- Support accurate Mapbox place search, pin movement, reverse geocoding, and six coordinate formats.
- Provide one fully configured bar-pendant product with variants, mockup, engraving area, safe margins, and six templates.
- Persist guest and authenticated design projects with version-safe updates and account claiming.
- Calculate prices server-side and complete Stripe test checkout.
- Create immutable order-item design snapshots and production jobs after verified payment.
- Let authorized operators review designs, generate/download safe SVGs, complete QC, and advance valid job states.
- Establish multi-tenant data isolation, role authorization, audit logging, and privacy controls.
- Establish basic kiosk presentation and session architecture.

### Non-goals for MVP

- Direct laser control or unattended machine execution
- AI-generated raster art or unconstrained AI-generated SVG
- Full inventory forecasting, purchasing, or warehouse management
- Marketplace integrations, seller payouts, or a template marketplace
- Arbitrary customer font uploads or arbitrary SVG uploads
- International tax automation beyond the chosen Stripe configuration
- Advanced shipping-carrier label purchasing
- Native mobile applications
- Multi-region active-active infrastructure

## 4. Personas and jobs to be done

### Gift customer

When I want to commemorate an important place, help me create something beautiful without requiring design expertise, so I feel confident the final object matches the memory I intended.

Needs: emotional guidance, accurate place selection, quick comparison of templates, realistic preview, simple approval, guest checkout, order tracking.

### Business owner

When I run an engraving business, let me configure sellable products and repeatable production rules, so more personalized orders can be processed without manual design work on every sale.

Needs: tenant branding, catalog control, staff roles, pricing, templates, locations, subscriptions, reporting, audit visibility.

### Designer

When a layout needs review or a template needs improvement, give me structured design controls within physical constraints, so good layouts can become reusable rather than one-off files.

Needs: template versions, product compatibility, preview surfaces, safe-area validation, issue flags.

### Production operator

When paid orders arrive, show me exactly what is approved and what to do next, so I can produce safely without interpreting customer intent.

Needs: queue, immutable snapshot, product/material details, SVG export, machine/material preset, expected time, notes, QC, state transitions.

### Kiosk customer and device

When a customer is standing at a market or shop, guide them through a fast, touch-friendly design and purchase session that resets safely for the next person.

Needs: large targets, quick catalog, ready-time estimate, pickup contact, session timeout, QR handoff, no admin access.

### Platform administrator

When operating Coordinate Studio, let me investigate account, payment, tenant, and job issues without bypassing privacy or silently changing business records.

Needs: support tooling, audit trail, feature flags, safe impersonation policy, provider event inspection.

## 5. Core customer journey

### 5.1 Choose a product

- Show active products and available variants for the resolved tenant.
- Display current server-sourced pricing, material, color, size, inventory message, production estimate, and product imagery.
- Disable invalid or inactive combinations.
- Preserve selection when moving into the designer.

### 5.2 Choose a location

- Search an address, landmark, business, park, or place with debounced requests.
- Select a result, view a map, and drag the pin to an exact point.
- Optionally use browser geolocation after explicit permission.
- Support validated manual latitude/longitude entry.
- Reverse geocode a moved pin without making the address authoritative over coordinates.
- Store coordinates at seven decimal places, provider ID, display label, and address separately.
- Degrade to manual coordinates when Mapbox is unavailable.

### 5.3 Personalize

- Configure primary/secondary text, date, short message, coordinate format, approved font, size, letter spacing, alignment, position, approved icon, and divider/border when allowed by the selected template.
- Update the preview immediately and maintain undo/redo for customer-visible changes.
- Validate content lengths and character support before approval.
- Never accept raw markup as text or icon input.

### 5.4 Select a template

Initial data-driven templates:

1. Minimal Coordinates
2. Coordinates with Date
3. Coordinates with Names
4. Compass Location
5. Heart Location
6. Location and Short Message

Templates define slots and constraints, not executable code. Template versions already used in paid orders are immutable.

### 5.5 Preview and approve

- Show a 2D engraving canvas and product mockup.
- Show physical dimensions and an optional safe-area overlay.
- Block approval when required content is missing, geometry is outside the safe area, unsupported glyphs are detected, or export validation fails.
- Require a spelling/date/location approval checkbox.
- Save an approval timestamp and design version.

### 5.6 Save, cart, and checkout

- Save drafts anonymously using an opaque, hashed guest token.
- Allow a signed-in customer to claim eligible guest designs.
- Duplicate and archive saved projects.
- Add one approved design version to a cart item.
- Recalculate product availability, price, tax, and shipping on the server before creating checkout.
- Create orders only through a verified, idempotent payment event reducer.

## 6. Operator journey

1. Open the tenant-scoped queue.
2. Filter by ready, needs review, engraving, QC, completed, failed, pickup, or shipped.
3. Open a job and review immutable design, order, product, material, coordinates, personalization, estimate, and notes.
4. Confirm valid export and choose an allowed machine/material preset.
5. Generate or download a versioned file with checksum.
6. Start production, record timing, and move to QC.
7. Complete the required checklist; a failed result requires a reason and returns to review.
8. Mark production complete, then ready for pickup or shipment.

Every privileged mutation writes an audit record. Production states follow an allowlisted transition graph and an expected-version check prevents two operators from silently overwriting one another.

## 7. Functional requirements

### Identity and tenancy

- Supabase Auth supports email-link or OAuth customer authentication and staff sessions.
- For the public Shopify app, verified Shopify session tokens authenticate the embedded merchant workspace and bootstrap the shop tenant/owner before any merchant UI; Supabase is not a pre-OAuth install dependency.
- Guest creation and checkout remain possible.
- Tenant is resolved from trusted host/subdomain or authenticated membership, never accepted as an unrestricted request parameter.
- Server-side authorization checks membership status and role for every protected operation.
- Business owner, administrator, designer, production operator, customer, and kiosk-device roles are supported.
- Staff invitations expire and can be revoked.

### Catalog

- Tenant staff can manage products, variants, materials, mockups, engraving areas, pricing, status, and production estimates.
- Tenant owners can connect a supported storefront and explicitly select products to import under the staged, tenant-scoped contract in `docs/product/STOREFRONT_SYNC.md`.
- Imported product media is mirrored as immutable versioned assets; published variants use an approved render profile so catalog, designer, approval, and order snapshots reference the same base image and calibration.
- Storefront sync never invents or overwrites production geometry, safe margins, material presets, compatible templates, or render approval.
- SKUs and slugs are unique within their proper scope.
- A variant can be inactive without deleting historical orders.
- Physical values use millimeters; money uses integer minor units.

### Design projects

- Projects have owner or hashed guest access, tenant, variant, template, location, format, canvas state, elements, version, status, and timestamps.
- Important searchable fields remain relational columns; flexible canvas state may use JSON.
- Updates use version checks and reject stale writes.
- Ordered design snapshots are not affected by later project edits.

### Commerce

- Cart pricing is a convenience; checkout recomputes authoritative totals.
- Stripe Checkout is the first payment UI for Coordinate Studio's direct storefront.
- A Shopify-connected shopper uses the merchant's Shopify cart and checkout exclusively. Shopify remains authority for variant price, discounts, tax, payment, customer data, and fulfillment; Coordinate Studio carries only an opaque approved design reference into the order.
- Webhook signatures are verified from raw payloads.
- Provider event IDs are stored uniquely before processing.
- A database transaction reduces a new event into payment, order, and production-job changes.
- Replayed events are safe and return success after the original processing completes.

### Production files

- SVG includes physical millimeter dimensions and normalized viewBox.
- Export is constructed from validated internal elements; user-authored SVG/HTML is prohibited.
- Scripts, remote resources, event handlers, foreign objects, filters, raster images, and unnecessary masks/clips are prohibited.
- Text-preserving and path-conversion capabilities are explicit; do not claim path conversion until a licensed server-side font pipeline exists.
- Every stored production file has format, version, path, byte size, checksum, and generation metadata.
- Files are generated only from approved immutable design snapshots.

### Kiosk

- Kiosk routes require a provisioned device identity scoped to one tenant/location.
- Inactivity warning and reset remove customer data from the device.
- Active cart survives transient refresh within session expiry.
- Admin routes are inaccessible even if manually entered.
- QR handoff uses a short-lived signed claim token and does not expose raw cart/session IDs.

### AI recommendations (post-MVP foundation)

- AI is optional and the base designer works without it.
- Natural-language input returns strict schema-versioned JSON that is validated before use.
- AI can recommend templates, messages, layout adjustments, or products.
- AI cannot change prices, payments, order state, production state, tenant membership, inventory, or records directly.
- Prompts omit unnecessary customer address/contact data and raw coordinates when the task does not require them.

## 8. State machines

### Design

`DRAFT → READY_FOR_APPROVAL → APPROVED → ORDERED → ARCHIVED`

- Editing an approved-but-not-ordered project creates a new draft version.
- Ordered snapshots never return to draft.

### Order

`PENDING_PAYMENT → PAID → AWAITING_APPROVAL | READY_FOR_PRODUCTION → IN_PRODUCTION → READY_FOR_PICKUP | SHIPPED → COMPLETED`

- `CANCELLED` is terminal except for a separately modeled replacement order.
- Payment and fulfillment state are stored separately even when a customer-facing label combines them.

### Production job

`QUEUED → NEEDS_REVIEW | READY → ENGRAVING → QUALITY_CONTROL → PASSED → COMPLETED`

- `QUALITY_CONTROL → FAILED → NEEDS_REVIEW` requires a reason.
- `CANCELLED` requires authorized order cancellation or administrative remediation.

## 9. Non-functional requirements

### Security and privacy

- Treat coordinates and private addresses as sensitive customer data.
- Use TLS, secure HTTP-only cookies, least-privilege service credentials, rotation, and environment-managed secrets.
- Apply defense-in-depth tenant filtering in repositories plus PostgreSQL row-level security where compatible with the Prisma connection model.
- Add CSRF protection to cookie-authenticated mutations that are not inherently same-origin server actions.
- Rate-limit authentication, location search, guest-token, checkout, export, and webhook surfaces by appropriate keys.
- Validate content type and size before storage; scan user uploads when enabled.
- Hash guest/order access tokens and privacy-relevant IP values.
- Redact raw location, address, email, phone, tokens, SVG content, and provider payload secrets from logs.
- Define retention and deletion behavior before production launch.

### Reliability

- Payment processing and production-job creation are idempotent.
- Expensive export and image work moves to a durable queue before launch volume.
- External-provider calls use timeouts, bounded retries with jitter, and explicit fallback states.
- Health endpoints expose configuration readiness, not secret values.
- Backups, migration rollback, and restore drills are documented before live orders.

### Performance

- Target LCP under 2.5 seconds at p75 on representative mobile connections.
- Target interaction response under 100 ms for local canvas edits.
- Debounce search and abort superseded Mapbox requests.
- Cache public catalog data by tenant and invalidate on catalog publish.
- Paginate operator tables on the server.
- Lazy-load map/canvas and product mockups where they are not needed in the first viewport.

### Accessibility

- Target WCAG 2.2 AA.
- All workflows must be keyboard operable except inherently spatial dragging, which needs equivalent numeric/nudge controls.
- Canvas elements expose meaningful accessible controls and summaries.
- Touch targets are at least 44 by 44 CSS pixels in customer and kiosk modes.
- Errors associate with fields and are announced.
- Reduced-motion preference is respected.

## 10. Analytics and measurement

### North-star metric

**Approved-design-to-paid-order conversion rate**, segmented by tenant, channel, product, and new/returning customer.

### Supporting metrics

- Product-view to designer-start rate
- Location-search success and fallback rate
- Time to first valid preview
- Template selection and conversion rate
- Safe-area failure frequency by product/template
- Design save, abandonment, return, and account-claim rate
- Checkout start, completion, and payment failure rate
- Paid-to-production-ready time
- Rework/QC failure rate
- Estimated versus actual production time
- Kiosk session completion and timeout rate

### Event rules

Capture product selected, location search attempted/result selected, pin moved, template selected, personalization started, preview valid, design saved, add to cart, checkout started, purchase completed, design abandoned, export generated, job completed, kiosk started, and kiosk converted.

Never include raw coordinates, precise addresses, customer messages, emails, phone numbers, access tokens, or production SVG content in analytics payloads.

## 11. Launch acceptance criteria

The MVP is releasable when all of the following are demonstrated in a production-like environment:

- A guest and authenticated customer can complete the core customer journey on mobile and desktop.
- Six required coordinate formats pass reference tests for positive/negative and boundary values.
- All six templates render within the configured bar-pendant area with supported content.
- Invalid text/geometry blocks approval and explains remediation.
- A saved guest design can be claimed after sign-in without losing ownership controls.
- Stripe test payments create exactly one paid order and one job despite duplicate/reordered webhook delivery.
- A tenant staff member cannot query or mutate another tenant’s records through UI, API, direct IDs, search, or export.
- An operator can generate a versioned valid SVG, pass QC, and complete the job.
- SVG security tests reject or escape malicious text and prohibited constructs.
- Kiosk timeout clears personal session state and admin paths stay unauthorized.
- Critical workflows have automated unit, integration, authorization, webhook, tenant-isolation, and end-to-end coverage.
- Logs and analytics have been inspected for sensitive-data leakage.
- Backup/restore, incident, payment reconciliation, and manual production fallbacks are documented.

The public Shopify App Store release adds the complete submission definition in `docs/launch/SHOPIFY_APP_STORE_PRODUCTION_PLAN.md`: embedded authentication, self-service tenancy, calibrated publication, theme app extension, Shopify cart/checkout, paid-order production jobs, Shopify App Pricing, protected-data/compliance handling, production hardening, listing assets, and review evidence are all required before submission.

## 12. Dependencies and assumptions

- One legal/business entity operates the initial Coordinate Studio platform and Stripe account; connected-account payouts are not in MVP.
- Supabase hosts PostgreSQL, authentication, and private file storage initially.
- Mapbox provides search/geocoding and browser mapping under the business’s configured terms and quotas.
- Vercel is the target for the production Next.js application; the current local preview runtime remains provider-neutral.
- Operators download files for review/import into supported engraving software; there is no direct machine control.
- The first product uses a rectangular front engraving area and approved fonts/icons.
- Product taxes, shipping regions, returns, privacy policy, and production disclaimers require business/legal confirmation before launch.

## 13. Open decisions before Sprint 3

- Initial authentication methods and whether staff/customer auth share one Supabase project
- Production host pattern for tenants: subdomain, path, custom domain, or staged combination
- Font licensing and text-to-path implementation
- Private storage policy and signed URL lifetime for proofs/production files
- Initial sales-tax/shipping scope and pickup markets
- Guest checkout contact requirements
- Kiosk provisioning and device rotation process
- Data retention window for abandoned designs and precise location data
