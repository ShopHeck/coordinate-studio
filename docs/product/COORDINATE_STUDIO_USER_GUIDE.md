# Coordinate Studio user guide

This guide explains the current Sprint 5 build, the customer purchase path, the protected studio production workflow, and the remaining account-bound setup needed for a hosted end-to-end run.

## What Coordinate Studio does

Coordinate Studio turns a meaningful location into a customer-approved engraving design. The current build connects five important workflows:

1. A customer chooses a tenant-owned product and variant.
2. The customer searches for a place with Mapbox or enters exact coordinates manually.
3. The designer formats the coordinates, applies one of six production-aware templates, and validates the composition against the product's safe engraving area.
4. The customer saves and explicitly approves an immutable version, adds it to a server-priced cart, and can continue to Stripe Checkout when test credentials are configured.
5. A verified payment creates versioned production jobs so authorized staff can review, export, quality-check, and complete the approved work.

The browser is a design and operator interface, not the production authority. The server derives the tenant, role, price, ownership, geometry, approval version, order state, job transitions, SVG bytes, checksum, and private path. A Stripe redirect does not mark an order paid; only a verified webhook can do that.

## Preview

### Customer-facing home

![Coordinate Studio home](../../output/playwright/coordinate-studio-guide/coordinate-studio-home.png)

### Location and coordinate selection

![Location designer](../../output/playwright/coordinate-studio-guide/location-designer.png)

The screenshot shows the honest fallback used when Mapbox is not configured: manual latitude and longitude remain available, while provider-backed place search is disabled rather than simulated.

### Engraving designer and safe-area proof

![Engraving designer](../../output/playwright/coordinate-studio-guide/design-studio.png)

The proof displays the physical engraving area, safe margin, selected template, formatted coordinates, and deterministic geometry status before approval.

### Protected operator workspace

![Protected operator workspace](../../output/playwright/sprint5-operator/protected-operator-workspace.png)

This is the intentional signed-out state. The route verifies Supabase identity and active tenant membership before loading any production data. Once a real staff account is granted membership, the same route renders live tenant metrics, queue rows, immutable order review, controlled transitions, export files, and audit history.

### Protected workspace on mobile

![Protected operator workspace on mobile](../../output/playwright/sprint5-operator/protected-operator-workspace-mobile.png)

## Quick start for a local preview

From the repository root:

```bash
npm install
npm run db:generate
npm run dev
```

Open `http://localhost:3000`. If that port is occupied, Next.js prints the alternate local URL in the terminal.

The public catalog can render from a clearly labeled preview dataset without provider credentials. Saved projects, carts, and orders require PostgreSQL. The connected Supabase project already contains the current migrations and demo seed.

## Customer workflow, step by step

### 1. Start a design

Select **Start a design** or **Create yours** from the home page. The designer opens at the product-selection step.

### 2. Choose the product configuration

Select the product, material, color, and available variant. The current database seed includes a bar pendant with a defined price and physical engraving area. The server will reload this catalog record later instead of trusting values sent by the browser.

### 3. Choose a meaningful location

There are two supported paths:

- With `NEXT_PUBLIC_MAPBOX_TOKEN` configured, search for a place, choose a result, then fine-tune the point on the map.
- Without Mapbox, enter latitude and longitude manually. This is the active local fallback shown in the preview.

The screen updates the human-readable location and coordinate proof. Do not include private coordinates in analytics or support screenshots.

### 4. Choose the coordinate format

Select the presentation that best fits the product. The domain supports:

- Decimal degrees
- Degrees and decimal minutes
- Degrees, minutes, and seconds
- Compact coordinates
- Cardinal-direction variants

The displayed text changes without changing the selected physical point.

### 5. Save the location draft

Continue from the location step to create a guest-owned project. Coordinate Studio stores an opaque guest-session hash, not an authoritative tenant ID from the browser. Refresh the saved project URL to confirm that the draft resumes correctly.

### 6. Choose an engraving template

The seeded catalog provides six data-backed templates:

1. Minimal Coordinates
2. Coordinates with Date
3. Coordinates with Names
4. Compass Location
5. Heart Location
6. Location and Short Message

Choose a template before editing its allowed personalization fields.

### 7. Personalize the design

Depending on the template, enter names, initials, a date, place text, or a short message. Adjust the allowed typeface, alignment, text scale, and letter spacing controls. The application does not accept customer-authored SVG or markup.

### 8. Read the production proof

The right-hand proof shows:

- The physical engraving dimensions in millimeters
- The dashed safe margin
- The exact coordinate text
- The selected personalization
- A **Safe to engrave** result or an overflow warning

The server recomputes the same geometry during save and approval. A green browser preview alone is not authority to manufacture.

### 9. Save the exact design version

Select **Save design**. Wait for the saved-version confirmation before approving. If a temporary database connection error appears, the visible preview is preserved; verify the error and explicitly select **Save design** again. Coordinate Studio never blindly transport-retries a write because the first attempt may have committed.

### 10. Approve the version

Review and select all three confirmations:

- Names, dates, and messages are correct.
- The place and coordinates are correct.
- The layout is approved for engraving.

Then select **Approve version**. The server rebuilds the design, rejects unsafe geometry, and freezes an immutable approval snapshot. Editing an approved project is intentionally blocked; use **Duplicate** to create a new draft.

### 11. Add the approved design to the cart

Only an owned, current, approved snapshot can become a cart line. Select **Add approved design to cart**. The server loads the active product price and currency; client-supplied price or tenant data is rejected.

### 12. Review the cart

Open **Cart** to review the design, quantity, unit price, and total. Quantity mutations use optimistic versions so concurrent or stale changes fail instead of silently overwriting newer state.

### 13. Begin checkout

Enter the customer email and select the checkout action. When Stripe test credentials are configured, Coordinate Studio creates or reuses one idempotent hosted Checkout session and redirects to Stripe. A provider failure returns the cart to a recoverable state when the failure is definite.

### 14. Confirm the order

After payment, Stripe sends a signed event to `/api/webhooks/stripe`. Coordinate Studio verifies the raw signature and validates the Checkout mode, session, amount, currency, metadata, and payment state before marking the order paid. The confirmation page is limited to the owning guest or signed-in customer.

### 15. Sign in and claim guest work

Select **Sign in to claim** from an owned guest project. Supabase sends a magic link when email delivery is configured. After the callback synchronizes the authenticated user, the application performs an explicit claim; signing in alone does not silently transfer guest data.

## Studio and operator workflow

The **For studios** navigation opens `/dashboard`. Sprint 5 makes this a protected, tenant-scoped production workspace.

1. Sign in with a Supabase Auth user that has an active tenant membership.
2. Review the dashboard metrics or open **Production** for the live queue.
3. Open a job through its order. Check the customer, product, coordinates, personalization, safe geometry, and immutable snapshot facts.
4. Choose an active machine profile and add internal notes where needed.
5. Move the current job through only the actions presented for its state. Each request includes the current version; another operator's earlier write causes a safe conflict instead of an overwrite.
6. In `READY` or a later exportable state, select **Generate SVG**. The server validates the stored order snapshot, builds allowlisted SVG, hashes the exact bytes, reserves a version, and uploads it privately.
7. Download a ready file through the application. It repeats authorization, verifies byte size and checksum, and audits access.
8. After engraving, send the job to quality control. A pass requires spelling, placement, and finish; a failure requires a reason and returns the job to a controlled rework path.
9. Move a passed job to complete. The order becomes complete when all its production jobs are complete.

Coordinate Studio exports a file for operator review. It does not send commands to the seeded UV laser profile or any physical machine.

## What the tool deliberately does not do

- It does not let AI change prices, payments, tenant access, orders, inventory, production jobs, or production files.
- It does not trust a browser-supplied tenant, role, price, order state, or job state.
- It does not accept user-authored SVG, scripts, remote image references, filters, event handlers, or arbitrary markup.
- It does not mark payment complete because a customer returned from Stripe.
- It does not directly control an engraving machine.
- It does not use the private Storage bucket as authorization; every download is authorized by the application first.
- It does not present kiosk or direct-machine control as completed integrations.

## Provider configuration checklist

Keep all secrets in ignored `.env.local` for development and in the hosting provider's secret store for deployment.

### Supabase

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only; required for private production exports)
- `DATABASE_URL`
- `DIRECT_URL`
- `GUEST_SESSION_HMAC_SECRET`

Add the deployed application URL and `/auth/callback` URL to Supabase Auth after the production hostname is known. The first controlled owner identity, `shopheckllc@gmail.com`, has an active `BUSINESS_OWNER` membership. For local acceptance, run the app on port 3012 and open the newest magic-link email; older port-3000 links target another local service and should not be used.

### Mapbox

- `NEXT_PUBLIC_MAPBOX_TOKEN`

Without this token, the designer intentionally uses manual coordinates and disables place search.

### Stripe test mode

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `NEXT_PUBLIC_APP_URL`

Point the Stripe test webhook at `/api/webhooks/stripe`. Use Stripe test credentials only until the full hosted acceptance path passes.

## A recommended five-minute demo

1. Open the home page and select **Start a design**.
2. Choose the seeded bar pendant and matte-black variant.
3. Enter `40.6694`, `-73.9624` for Brooklyn Botanic Garden.
4. Choose decimal degrees with cardinal directions.
5. Select **Coordinates with Names** and enter `M + A`.
6. Show the `38 x 8 mm` proof and dashed safe margin.
7. Save, review all three confirmations, and approve the immutable version.
8. Add it to the cart and point out that price is loaded by the server.
9. Open **For studios** and show that production data fails closed until a real active staff membership is present.
10. With staff access configured, open the paid order, review its immutable snapshot, generate the private SVG, complete QC, and finish the job.

## Troubleshooting

### Place search is disabled

Add a valid `NEXT_PUBLIC_MAPBOX_TOKEN`, restart the development server, and reload the designer. Manual coordinates are expected to work without Mapbox.

### Checkout says Stripe is unavailable

Add Stripe test keys and the application URL, restart the server, then register the signed webhook endpoint. Do not treat a return redirect as proof of payment.

### A saved project returns not found

Guest projects are bound to the opaque browser session that created them. Use the original browser profile or sign in and explicitly claim the project before changing devices.

### A save or approval reports a temporary service error

The UI preserves the preview or saved design. Confirm which action failed before explicitly retrying it. Read-only pooler connection establishment has a short bounded retry; writes are intentionally not transport-retried.

### Approval is unavailable

Save the latest changes, resolve every safe-area warning, and select all three approval confirmations. Approved projects cannot be edited in place.

### The order remains unpaid after returning from Stripe

Inspect the signed webhook delivery and reducer result. The return page is not payment authority, and mismatched amounts, currencies, sessions, or modes are deliberately rejected.

## Current delivery boundary

Sprints 1–5 are complete: foundation, catalog/location, designer/approval/identity, cart/Stripe/order creation, and the role-gated production/export/QC workflow. Sprint 6 adds tenant administration, staff invitations, brand/catalog management, subscriptions, and feature entitlements.
