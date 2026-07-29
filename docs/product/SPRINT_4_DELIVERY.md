# Sprint 4 delivery record

## Outcome

Sprint 4 completes the first purchase loop. A guest or signed-in customer can add an owned, approved design to a server-priced cart, update quantity, enter checkout, resume or cancel a pending provider session, complete Stripe test Checkout, and view an owner-scoped confirmation whose status comes only from a verified webhook.

## Delivered behavior

- `Cart`, `Order`, and `Payment` use optimistic versions; checkout locks a cart with `CHECKOUT_PENDING`.
- Cart mutations accept no tenant, currency, unit price, subtotal, or total authority from the browser.
- Only the actor's approved, current design snapshot and an active catalog variant can become a line item.
- Checkout revalidates every item and copies its immutable approval snapshot into `OrderItem.designSnapshot`.
- Stripe Checkout uses hosted payment collection, test-mode key validation, a stable provider idempotency key, US shipping collection, a 30-minute expiry, and internal opaque metadata.
- Definite provider failures restore the cart. Ambiguous failures preserve the pending aggregate for a same-key retry.
- Webhooks verify the raw body asynchronously, persist one provider event ID, reduce supported events transactionally, and retain only a sanitized internal summary.
- Fulfillment validates mode, metadata, Checkout session, amount, currency, and payment state before changing order state.
- Successful state is terminal against a later failure event; asynchronous success may repair an earlier failure.
- Guest order access uses an independent opaque cookie whose HMAC hash is stored. Signed-in history is scoped by tenant and user.
- Supabase SSR refresh preserves response headers and validates server claims; database migrations enable RLS and remove application-table grants from browser roles.

## HTTP surface

- `GET /api/v1/cart`
- `POST /api/v1/cart/items`
- `PATCH|DELETE /api/v1/cart/items/:itemId`
- `POST /api/v1/checkout-sessions`
- `POST /api/v1/checkout-sessions/cancel`
- `GET /api/v1/orders/:orderId`
- `POST /api/webhooks/stripe`

## Acceptance evidence

The automated PostgreSQL/API purchase journey proves:

1. Client price and tenant injection are rejected.
2. Server price is loaded from the active variant and quantities use integer-cent arithmetic.
3. Stale cart versions receive a conflict and pending carts reject mutation.
4. One checkout idempotency key creates/reuses one pending payment and provider session.
5. An amount-mismatched signed webhook is recorded but does not fulfill.
6. A valid signed payment completes exactly one order; replay is duplicate-safe.
7. A later failed event cannot regress the successful order/payment.
8. A different guest cannot read the confirmation.
9. A definite checkout-provider failure restores the cart.

The quality gate also covers payment reducer ordering, cart schemas/totals, existing coordinate/design/production domains, server-rendered route content, Prisma validation, type checking, lint, and a production build.

## Supabase activation

The HeckHoldings `Coordinate Studio` Supabase project is now active in `us-east-2` and linked locally. All four reviewed Prisma migrations are applied, the demo tenant/product/six templates are seeded, all 31 application tables have RLS enabled, database SSL enforcement is on, email authentication responds through the public publishable key, and both Supabase database advisors report no warning-level issues.

Live acceptance still requires a real magic-link/claim round trip, production redirect URLs once a hostname exists, Stripe test keys plus a webhook endpoint for `/api/webhooks/stripe`, Mapbox credentials, and hosted end-to-end acceptance.

## Sprint 5 entry point

Promote paid order items into role-gated production jobs idempotently. Build the operator queue, explicit versioned state transitions, allowlist SVG export from the immutable order snapshot, private object storage, checksums, quality control, timing, and audit records. Payment state must not directly operate a machine or accept live canvas state as production authority.
