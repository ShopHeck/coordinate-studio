# Shopify App Pricing launch contract

**Prepared:** July 31, 2026
**Revised:** August 5, 2026

**Authority:** Shopify App Pricing for public app `403999752193`

**Status:** Exact recurring plans and usage meter saved; final billable-event acceptance remains open during the review-store trial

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

On August 1, the owner approved a profitability revision to $39, $99, and $249
per month, with 50, 300, and 1,500 included exports and additional-export rates
of $0.35, $0.25, and $0.15. The repository now treats those exact terms as the
launch contract. All three Shopify-hosted recurring prices were saved and then
verified after reload; the English listing disclosures were also updated and
verified at 50, 300, and 1,500 included exports. The exact export meter was
retried after the price changes and Shopify returned `Error creating event
handle` again, so the additional-export rates are still not active.

The account state was reverified on August 3. All three recurring prices and
trials remain correct. A fresh Starter-plan attempt used invoice name
`Ready SVG export` and exact handle `production_ready_export`; Shopify again
returned `Error creating event handle` before any included units or rates could
be saved. The recurring plan was left unchanged, billing remains in `observe`,
and the credential-free escalation documented in
`SHOPIFY_APP_PRICING_SUPPORT_ESCALATION_2026-08-03.md` is now with a live
Shopify Partner Support advisor. The advisor was asked to preserve the exact
plans and handle and to provide a case/reference number.

On August 5, Support ticket `69353522` restored meter creation. The exact
`production_ready_export` meter with invoice label `Ready SVG export` was saved
on all approved plans. A real production SVG event received HTTP 202 from App
Events, but the matching asynchronous App Billing Event returned
`PERIOD_CLOSED`: the review store's 14-day trial has no current billing cycle.
Four diagnostic events were audit-voided and excluded from usage. Enforcement
remains in `observe` until a no-trial review-store-only acceptance contract, or
the end of the current trial, produces both the transport receipt and a
successful billing event. The approved public plan prices and trials must not
be changed merely to make this test pass.

## Recommended v1 plans

Launch with monthly billing only. This keeps the first lifecycle rehearsal
small and avoids mixing a yearly-only contract with usage that Shopify bills on
a monthly cycle.

| Plan | Monthly price | Trial | Published products | Included ready SVG exports | Additional export |
| --- | ---: | ---: | ---: | ---: | ---: |
| Starter | $39 USD | 14 days | 3 | 50/month | $0.35 USD |
| Studio | $99 USD | 14 days | 25 | 300/month | $0.25 USD |
| Scale | $249 USD | 14 days | 100 | 1,500/month | $0.15 USD |

The price, trial, published-product, included-export, and overage terms are
centralized in integer minor units in
`lib/domain/billing/shopify-app-pricing.ts`. The revised recurring prices and
source disclosures are locked. On August 11, all three hosted plan feature
descriptions were changed to the six factual v1 features and verified after a
fresh merchant-facing reload without changing price, trial, allowance, or
additional-export rates.

Staff seats, store-location allowances, and kiosk mode are intentionally absent
from the v1 public contract. Their interfaces and plan enforcement are not part
of this release candidate, so they must not appear in hosted plan descriptions,
listing copy, screenshots, or reviewer narration.

Enterprise remains a sales-assisted future tier, not a fourth public launch
plan. Keep the first App Store submission to three exact self-serve plans; add
an Enterprise contract only after Shopify billing, multi-store entitlements,
support terms, and real unit economics are defined.

## Plan configuration contract

The following revised recurring configuration is saved for every public plan in
**Pricing details → Manage → Public plans**:

1. Select monthly recurring billing.
2. Enter the approved monthly price and a 14-day free trial.
3. Use `/shopify` as the welcome link.
4. Save the billing model, then add the English display name and the six
   factual features locked in `shopify-app-store-listing.en.json`:
   - Starter: 3 personalized products; 50 ready SVG exports; shopper engraving
     previews; production job workspace; private SVG files and quality checks.
     Add paid design snapshots as the sixth feature.
   - Studio: 25 personalized products; 300 ready SVG exports; shopper engraving
     previews; production job workspace; private SVG files and quality checks.
     Add paid design snapshots as the sixth feature.
   - Scale: 100 personalized products; 1,500 ready SVG exports; shopper
     engraving previews; production job workspace; private SVG files and quality
     checks; paid design snapshots.
5. Record Shopify's actual plan/item handles. Map them to
   `SHOPIFY_STARTER_PLAN_HANDLE`, `SHOPIFY_STUDIO_PLAN_HANDLE`, and
   `SHOPIFY_SCALE_PLAN_HANDLE` only through the approved secret-management
   workflow. Do not infer handles from display names.
6. Do not select approval to charge outside Shopify Billing.

The exact `production_ready_export` meter now exists with the approved included
units and additional-export rates. The plan handles are non-secret account
identifiers, but the runtime mappings still move only through the approved
secret-management workflow. Billable-event acceptance remains separate from
configuration and requires a valid current billing cycle plus a successful App
Billing Event.

Until the verified Partner subscription contains that exact usage meter,
production enforcement treats the included export count as a hard allowance.
After Shopify verifies the meter, exports beyond the allowance remain available
and are delivered through the existing idempotent App Events ledger. Production
must remain in `observe` during rehearsal and must not launch publicly until
the full billing contract passes and Production is deliberately set to
`enforce`.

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
