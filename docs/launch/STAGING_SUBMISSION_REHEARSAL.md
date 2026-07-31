# Staging submission rehearsal

**Environment:** `https://staging-studio.ourcoordinates.com`

**Data rule:** Synthetic products, locations, orders, and identities only

**Authority rule:** Passing this rehearsal does not deploy or authorize production

## Automated gates

Run secret-bearing commands only through the staging Infisical scope:

```bash
infisical-agent-run --env staging -- npm run accept:staging-preflight
```

This infrastructure mode verifies the canonical staging origin, public legal
routes, anonymous worker denial, required provider configuration, two-store
tenant fixtures, and RLS/revocation on operational tables.

After the public app's App Pricing plans, Partner API authority, and the
`production_ready_export` meter pass no-charge acceptance on an
organization-owned development store, run the staging worker and strict gates:

```bash
infisical-agent-run --env staging -- npm run accept:staging-workers
infisical-agent-run --env staging -- npm run accept:staging-submission
```

The separate staging app rehearses application, database, worker, webhook, and
tenant-isolation behavior; Shopify's Partner API `activeSubscription` query is
public-app-only, so the public app lifecycle evidence remains a separate
submission gate. The first command invokes both authenticated workers without printing their
bearer credential. The strict submission command fails on missing App Pricing,
recent failed/stalled webhooks, durable or billing dead letters, stale usage,
subscription synchronization errors, or overdue privacy work.
Strict mode also requires a staging-only aggregate alert destination so an
injected worker failure can be observed outside the application.

## Live Shopify rehearsal order

Use the primary staging store for the merchant/buyer flow and the isolation
store only for cross-tenant denial. Record Shopify log URLs or screenshots in
the release evidence system; do not commit merchant credentials or webhook
bodies.

1. Install or reinstall `Coordinate Studio Staging` from a Shopify-owned surface.
2. Confirm App Home loads without an external sign-in or shop-domain field.
3. Select the no-charge staging plan and confirm the configured welcome link.
4. Import one synthetic physical product with at least one image and variant.
5. Configure material, millimeter engraving area, safe margin, template, and overlay.
6. Approve the exact render profile, publish it, and activate the theme app block.
7. On desktop and mobile storefronts, choose a synthetic location, personalize,
   approve, and add the exact Shopify variant to cart.
8. Complete a Shopify test checkout and verify one signed `orders/paid` delivery.
9. Confirm one immutable item, one queued production job, and no copied buyer
   identity/address fields in Coordinate Studio.
10. Generate the SVG, verify its checksum/private download, and confirm one
    `production_ready_export` event becomes `DELIVERED` internally.
11. In Shopify Dev Dashboard logs, confirm the App Billing Event is billable and
    associated with the correct meter. A `202` response alone is not acceptance.
12. Refund the personalized line. Confirm unstarted work is cancelled, active or
    completed work is preserved with an operator warning, and a late paid replay
    does not recreate production.
13. Trigger `customers/data_request`, `customers/redact`, and `shop/redact`
    through Shopify-supported delivery paths. Confirm real delivery logs,
    deduplication, export/purge jobs, credential redaction, and private evidence.
14. Reinstall and prove the isolation store cannot read or mutate the primary
    store workspace.

## Billing lifecycle matrix

| Scenario | Required evidence |
| --- | --- |
| First plan | Shopify-hosted selection; canonical Partner API projection; embedded plan label |
| Decline/denial | No paid entitlement; clear recovery path; no reinstall required |
| Upgrade | New limits apply only after canonical synchronization |
| Downgrade | Pending update and effective date shown; existing immutable records preserved |
| Cancel at cycle end | Access remains until Shopify reports the effective change |
| Frozen/past due | Synchronizer removes paid authorization; operator state remains readable |
| Reinstall | Fresh installation authority; current Shopify contract is resynchronized |
| Usage event | Internal idempotent ledger, Shopify `202`, then billable Dev Dashboard log |

## Evidence record

Complete this table for the release candidate. Links belong in the private
release record, not source control when they reveal account or customer data.

| Gate | Date | Tester | Result | Private evidence reference |
| --- | --- | --- | --- | --- |
| Infrastructure preflight | 2026-07-31 | Automated staging harness | Pass | Commerce-authority deployment `dpl_G35BJUz7FbWXcjRFYSH3iBFLV8Hk`; all 17 infrastructure checks pass |
| Strict submission preflight | 2026-07-31 | Automated staging harness | Expected block | All operational-health checks pass; only Shopify App Pricing authority and external operations alert delivery remain false |
| Shopify local-code AI self-review | 2026-07-31 | Shopify review skill | Conditional pass | 31 likely passes, zero likely failures, three review items: factual listing comparison, App Pricing acceptance, and full plan-change lifecycle |
| Authenticated privacy/billing workers | 2026-07-31 | Automated staging harness | Pass | Aggregate command result; no secret or customer fields |
| Install/reinstall |  |  |  |  |
| Billing lifecycle |  |  |  |  |
| Buyer-to-SVG vertical slice |  |  |  |  |
| Refund/cancellation safety |  |  |  |  |
| Compliance deliveries |  |  |  |  |
| Dead-letter recovery |  |  |  |  |
| Backup restore/deletion replay |  |  |  |  |
| Browser/mobile/accessibility |  |  |  |  |
| Shopify automated checks |  |  |  |  |

Submission remains blocked until every row passes and the protected-data,
legal, listing, and reviewer-package gates are complete.
