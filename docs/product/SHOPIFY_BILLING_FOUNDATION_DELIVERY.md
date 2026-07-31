# Shopify App Pricing foundation delivery

**Date:** July 29, 2026  
**Status:** Sprint 12 delivery implemented; provider acceptance not production-enabled

## What is complete

- Current Shopify App Pricing architecture, using Shopify-hosted plan selection.
- Canonical active-subscription lookup through Partner API `2026-07`.
- Strict binding to the server-derived tenant, connection, app GID, shop GID,
  and permanent `myshopify.com` domain.
- Allowlisted subscription projection with no token or raw response storage.
- Exactly one recognized Starter, Studio, or Scale handle required for access.
- `NO_ACTIVE_PLAN`, `TRIALING`, `ACTIVE`, and fail-closed `SYNC_ERROR` states.
- Embedded plan, usage, included quota, and projected-overage summary.
- Server-owned product/staff/location/kiosk/export entitlement policy.
- `off`, `observe`, and `enforce` rollout modes; development defaults to
  `observe`.
- One idempotent usage event per ready Shopify production SVG.
- Short-lived App Events authentication with no stored bearer token.
- A stable 46-character provider idempotency digest derived from the internal
  export ledger key; no merchant or buyer data enters the event.
- Immediate post-commit delivery plus lease expiry, optimistic attempt guards,
  bounded retries, dead letters, and a daily authenticated fallback worker.
- Periodic canonical Partner API reconciliation for plan changes that do not
  produce a welcome redirect.
- No Shopify usage event for previews, failed files, browser actions, or direct
  Coordinate Studio orders.
- RLS and browser-role revocation for subscription and usage tables.

## Evidence

- Prisma migration `20260729200357_shopify_app_pricing_foundation` applied to
  development.
- Schema/RLS/revocation smoke test passed.
- Active, no-plan, and unknown-plan synchronization flow passed.
- Existing Sprint 10 paid-order regression covers one committed event, leased
  delivery, refund/cancellation safety, and late paid replay.
- TypeScript, Prisma validation, focused unit tests, and lint pass.

## External steps still required

1. Create and configure a separately authorized non-Development Partner client
   before attempting subscription synchronization outside Development.
2. Verify that the embedded billing card shows the review store's active Studio
   projection and that refresh is idempotent in that environment.
3. Exercise denial, upgrade recovery, downgrade, cancellation, and reinstall
   in a non-production environment.
4. Approve the public Starter, Studio, and Scale pricing/trial/overage policy;
   then create the public plans without guessing commercial terms.
5. Release the billing worker to staging and confirm Shopify accepts one
   no-charge App Event.
6. Confirm the event is billable in Shopify Dev Dashboard logs and reconcile
   the quantity against Partner API subscription usage. A `202` alone is not
   sufficient evidence.
7. Rehearse retry and dead-letter recovery, then set staging to `enforce`,
   prove denial and upgrade recovery, and repeat the
   promotion decision for production.

Do not set production to `enforce` and do not attest billing readiness until
the real plan lifecycle and one real usage event pass end to end.

The live external checkpoint and acceptance procedure are tracked in
`docs/launch/SHOPIFY_APP_PRICING_ACCEPTANCE.md`.
