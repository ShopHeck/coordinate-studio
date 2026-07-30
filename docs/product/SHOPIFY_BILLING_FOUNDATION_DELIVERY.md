# Shopify App Pricing foundation delivery

**Date:** July 29, 2026  
**Status:** Development-accepted foundation; not production-enabled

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
- One idempotent pending usage event per ready Shopify production SVG.
- No Shopify usage event for previews, failed files, browser actions, or direct
  Coordinate Studio orders.
- RLS and browser-role revocation for subscription and usage tables.

## Evidence

- Prisma migration `20260729200357_shopify_app_pricing_foundation` applied to
  development.
- Schema/RLS/revocation smoke test passed.
- Active, no-plan, and unknown-plan synchronization flow passed.
- Existing Sprint 10 paid-order regression passed with the new assertion that
  repeated ready-file commits create one usage event.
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
5. Implement App Events authentication/delivery and durable retries from the
   internal usage ledger.
6. Reconcile delivered events against Partner API usage.
7. Set staging to `enforce`, prove denial and upgrade recovery, then repeat the
   promotion decision for production.

Do not set production to `enforce` and do not attest billing readiness until
the real plan lifecycle and one real usage event pass end to end.

The live external checkpoint and acceptance procedure are tracked in
`docs/launch/SHOPIFY_APP_PRICING_ACCEPTANCE.md`.
