# Shopify App Pricing launch contract

**Prepared:** July 31, 2026

**Authority:** Shopify App Pricing for public app `403999752193`

**Status:** Owner-approved recurring plans created; usage meter blocked by Shopify

## Verified account state

The live English App Store submission form now reports **3 public plans plus 1
private plan**. Shopify App Pricing is selected and the existing private
`shopify-test` plan has already passed the first no-charge contract and Partner
API verification on `coordinate-studio-review.myshopify.com`.

The upgraded lifecycle harness also passed a live `refresh` check on July 31:
Shopify returned the mapped Studio contract as active, billed every 30 days,
with no pending plan, no scheduled cancellation, and application enforcement
still in `observe`.

On July 31, the owner approved the launch terms. Shopify saved public plan
handles `starter`, `studio`, and `scale` with monthly prices of $29, $79, and
$199, 14-day trials, `/shopify` redirects, and free Partner/development-store
testing. The default pricing frequency is monthly. The English listing now
contains the matching display names and three factual feature disclosures per
plan. The outside-Shopify billing attestation remains unchecked.

The recurring plans do not yet contain usage charges. Shopify returned
`Error creating event handle` for the exact approved
`production_ready_export` handle both before and after the Starter plan was
saved. The editor then returned `Error saving plan` when the unsaved meter was
attached. The incomplete meter draft was removed before the recurring plan was
saved, so no public plan currently implies that overage billing is active.

## Recommended v1 plans

Launch with monthly billing only. This keeps the first lifecycle rehearsal
small and avoids mixing a yearly-only contract with usage that Shopify bills on
a monthly cycle.

| Plan | Monthly price | Trial | Published products | Staff | Locations | Kiosk | Included ready SVG exports | Additional export |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| Starter | $29 USD | 14 days | 3 | 1 | 1 | No | 50/month | $0.20 USD |
| Studio | $79 USD | 14 days | 25 | 5 | 3 | Yes | 500/month | $0.10 USD |
| Scale | $199 USD | 14 days | 100 | 25 | 10 | Yes | 2,500/month | $0.05 USD |

The product, staff, location, kiosk, and included-export limits already match
the server-owned entitlements in `lib/domain/billing/shopify-app-pricing.ts`.
Recurring price and trial now match the Shopify-owned contract. Included usage
and overage rates remain pending Shopify-owned commercial configuration and
must be compared manually before their eventual save.

## Plan configuration contract

The following recurring configuration is complete for every public plan in
**Pricing details → Manage → Public plans**:

1. Select monthly recurring billing.
2. Enter the approved monthly price and a 14-day free trial.
3. Use `/shopify` as the welcome link.
4. Save the billing model, then add the English display name and these factual
   top features:
   - Starter: 3 personalized products; 50 ready SVG exports; one location.
   - Studio: 25 personalized products; 500 ready SVG exports; kiosk mode.
   - Scale: 100 personalized products; 2,500 ready SVG exports; 10 locations.
5. Record Shopify's actual plan/item handles. Map them to
   `SHOPIFY_STARTER_PLAN_HANDLE`, `SHOPIFY_STUDIO_PLAN_HANDLE`, and
   `SHOPIFY_SCALE_PLAN_HANDLE` only through the approved secret-management
   workflow. Do not infer handles from display names.
6. Do not select approval to charge outside Shopify Billing.

The remaining billing-model work is to add the
`production_ready_export` usage meter and configure the included units and
additional-export rates exactly as approved above after Shopify resolves the
meter-creation error. The plan handles are non-secret account identifiers, but
the runtime mappings must still be promoted through the approved
secret-management workflow before public-plan lifecycle acceptance.

Shopify permits an organization-owned development store to select every plan
at an effective recurring and usage price of $0. That contract is still real
enough to test plan handles, welcome links, Partner API state, usage meters,
App Billing Event logs, and plan changes without charging a card.

## Correct acceptance topology

Shopify's `activeSubscription` query supports public apps only. Therefore:

- Use public Coordinate Studio app `403999752193`.
- Use an organization-owned development store with that public app installed.
- Keep the application billing enforcement mode at `observe`.
- Run the acceptance harness from the environment that owns the matching
  public-app connection and database record.
- Use the separate staging app for application, database, worker, webhook, and
  tenant-isolation rehearsal; never treat its non-public contract as App
  Pricing authority.
- Configure a separate production Partner client before changing production
  enforcement. A development credential must not be copied to production.

## Lifecycle execution order

Run each command only after completing the corresponding action on Shopify's
hosted pricing page. Commands never print Partner credentials.

```sh
infisical-agent-run -- npm run accept:shopify-billing -- \
  --tenant=shopify-coordinate-studio-review-02f8b504de70 \
  --shop=coordinate-studio-review.myshopify.com \
  --stage=first --expected-plan=starter

infisical-agent-run -- npm run accept:shopify-billing -- \
  --tenant=shopify-coordinate-studio-review-02f8b504de70 \
  --shop=coordinate-studio-review.myshopify.com \
  --stage=upgrade --expected-plan=studio

infisical-agent-run -- npm run accept:shopify-billing -- \
  --tenant=shopify-coordinate-studio-review-02f8b504de70 \
  --shop=coordinate-studio-review.myshopify.com \
  --stage=downgrade --expected-plan=studio --expected-pending-plan=starter

infisical-agent-run -- npm run accept:shopify-billing -- \
  --tenant=shopify-coordinate-studio-review-02f8b504de70 \
  --shop=coordinate-studio-review.myshopify.com \
  --stage=cancel-scheduled --expected-plan=studio

infisical-agent-run -- npm run accept:shopify-billing -- \
  --tenant=shopify-coordinate-studio-review-02f8b504de70 \
  --shop=coordinate-studio-review.myshopify.com \
  --stage=usage --expected-plan=studio --expected-usage-at-least=1
```

The remaining `declined`, `canceled`, `reinstall`, `recovery`, and idempotent
`refresh` stages use the same command shape. `declined` and `canceled` require
no `--expected-plan`; every other active stage requires one.

## Evidence required before enforcement

- Shopify-hosted plan page shows all three public plans and factual limits.
- Every welcome link returns to the embedded `/shopify` route.
- Partner API returns the expected current and pending plan state.
- A declined first charge grants no paid authorization.
- Upgrade, downgrade, scheduled cancellation, completed cancellation,
  reinstall, and recovery pass without support or manual database changes.
- One committed ready SVG produces one delivered `production_ready_export`
  event and one matching billable App Billing Event in Dev Dashboard logs.
- Retry and dead-letter recovery preserve one billable event per export.
- Embedded billing shows current plan, included units, consumed units, and
  projected overage without deriving authority from redirect parameters.

Production remains in `observe` until this evidence is complete and the
separately scoped production Partner client is configured.

## Official references

- [Shopify App Pricing](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing)
- [Public and private plans](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing/plans)
- [Combined subscription and usage](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing/subscription-billing/combined-subscription-and-usage)
- [Active subscription](https://shopify.dev/docs/api/partner/latest/active-subscription)
