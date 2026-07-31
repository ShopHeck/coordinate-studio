# Shopify App Pricing acceptance

**Date:** July 29, 2026  
**Owner:** Shop Heck LLC  
**App:** Coordinate Studio  
**Public app ID:** `403999752193`  
**Review store:** `coordinate-studio-review.myshopify.com`  
**Installed Shopify Admin handle:** `coordinate-studio-1`  
**Status:** Public recurring plans created; usage meter and lifecycle acceptance pending

## Acceptance invariant

Shopify is authoritative for the subscription contract and merchant charge.
The redirect `plan_handle` is only a synchronization trigger. Coordinate
Studio grants entitlements only after the Partner API returns an active
subscription for the trusted public app GID and the server-owned Shopify shop
GID. Billing enforcement remains `observe` until the full lifecycle passes.

## External checkpoint on July 29, 2026

- Shopify App Pricing is selected for the public app.
- The listing reports zero public plans and one Shopify-provided private plan.
- The public launch prices are not yet documented, so no public paid plan was
  created or guessed.
- The review store opens the installed embedded app successfully.
- Shopify's fixed `shopify-test` plan is confirmed at $0/month with no usage
  charges, redirects to `/shopify`, and authorizes only
  `coordinate-studio-review.myshopify.com`.
- Shopify confirmed the plan save and the hosted plan-selection page now shows
  **Test plan — Current — Free** under **Free to test**.
- The merchant approved the no-charge contract and Shopify redirected to the
  embedded `/shopify` route with `plan_handle=shopify-test`. Shopify also
  included a legacy `charge_id`; Coordinate Studio ignores that value and
  continues to require Partner API verification.
- A Partner API client named **Coordinate Studio Billing Development** exists
  with only the required **Manage apps** permission.
- The Partner organization ID, Partner API access token, public app GID,
  installed app handle, private plan mapping, and `observe` enforcement mode
  are configured in Infisical Development only. Staging and Production were
  not changed.
- The live acceptance harness queried Shopify's Partner API and accepted the
  review store's `shopify-test` contract as Coordinate Studio's `studio` plan.
  Shopify reported the subscription as `ACTIVE`, billed every 30 days, with no
  end-of-cycle cancellation scheduled.
- The accepted projection was persisted for tenant
  `shopify-coordinate-studio-review-02f8b504de70`.
- The billing branch is deployed to `https://studio.ourcoordinates.com`; the
  embedded shell now contains the Shopify-managed billing summary. Authenticated
  production subscription refresh remains intentionally unverified because no
  Development Partner credential was copied into Production.
- No public plan, public price, usage meter, outside-Shopify billing
  attestation, or production enforcement change was made.
- On July 31, the live English App Store submission form was rechecked and
  still reported **0 public plans plus 1 private plan**. The editable launch
  recommendation is recorded in `SHOPIFY_APP_PRICING_LAUNCH_CONTRACT.md`.
- Shopify's current no-charge testing supports every eligible public plan on a
  development store owned by the same Partner organization. Real plan testing
  must use the public Coordinate Studio app; the separately isolated staging
  app is not a substitute public App Pricing authority.
- The extended lifecycle harness passed a live `refresh` stage against the
  existing private Studio mapping. Shopify returned `ACTIVE`,
  `EVERY_30_DAYS`, no pending plan, and no scheduled cancellation while
  Coordinate Studio remained in `observe`.
- On July 31, the owner approved the launch pricing. Shopify saved the public
  handles `starter`, `studio`, and `scale` at $29, $79, and $199 per month,
  respectively, each with a 14-day trial, `/shopify` redirect, and free
  Partner/development-store testing. The App Pricing default is monthly.
- The English listing now shows all three public plans with matching display
  names and the approved factual product/export/location or kiosk features.
  The outside-Shopify billing attestation remains unchecked.
- Shopify rejected creation of the exact `production_ready_export` meter with
  its generic `Error creating event handle` response on two independent form
  attempts, including after Starter existed. The incomplete meter draft was
  removed before saving, so the public plans currently contain recurring
  charges only. Usage pricing is not accepted or active.
- Development Infisical remains in `observe`, but its public plan and meter
  mappings did not yet match the new account configuration during the
  post-creation boolean-only validation. No secret values were displayed or
  changed.

## Reversible setup sequence

1. Open the private test plan under **Pricing details → Manage → Private
   plans**.
2. Confirm the private plan is free and authorize
   `coordinate-studio-review.myshopify.com`.
3. Set its welcome link to `/shopify`. Shopify appends `plan_handle` and the
   embedded app immediately requests server-side Partner API verification.
4. Record the private plan's actual plan/item handle. Map exactly one of
   `SHOPIFY_STARTER_PLAN_HANDLE`, `SHOPIFY_STUDIO_PLAN_HANDLE`, or
   `SHOPIFY_SCALE_PLAN_HANDLE` to that handle in the non-production acceptance
   environment. For the current acceptance mapping, configure
   `SHOPIFY_STUDIO_PLAN_HANDLE=shopify-test`.
5. Create a Partner API client with only **Manage apps** permission.
6. Configure the four required Partner/App Pricing settings in development or
   staging through Infisical:
   `SHOPIFY_PARTNER_ORGANIZATION_ID`, `SHOPIFY_PARTNER_ACCESS_TOKEN`,
   `SHOPIFY_APP_GID`, and `SHOPIFY_APP_HANDLE=coordinate-studio-1`.
7. Keep `SHOPIFY_BILLING_ENFORCEMENT=observe`.
8. Open Shopify's hosted plan page from the embedded app, select the private
   test plan, approve the no-charge contract, and verify the `/shopify`
   welcome redirect.
9. Run the live acceptance harness:

   ```sh
   infisical-agent-run -- npm run accept:shopify-billing -- \
     --tenant=shopify-coordinate-studio-review-02f8b504de70 \
     --shop=coordinate-studio-review.myshopify.com \
     --stage=refresh --expected-plan=studio
   ```

10. Verify the embedded billing card reports the same plan and an active or
    trialing state.

The harness refuses production, requires `observe`, binds the request to the
existing active Shopify connection, queries the Partner API once, rejects an
unknown or mismatched current/pending plan, and only then stores the allowlisted
subscription projection. Its stage assertions cover first acceptance, refresh,
decline, upgrade, pending downgrade, scheduled/completed cancellation,
reinstall, recovery, and metered usage.

## Lifecycle acceptance matrix

| Case | Shopify action | Required Coordinate Studio result |
|---|---|---|
| First acceptance | Select the authorized no-charge public plan | Welcome redirect, Partner API active contract, recognized plan; `--stage=first --expected-plan=...` |
| Refresh | Use **Refresh verified plan** | Same active contract; no duplicate authority or usage |
| Decline | Decline the first public plan approval | Partner API returns no active contract; `--stage=declined` grants no paid authorization |
| Upgrade | Select a higher configured plan | Verified entitlement increase after `--stage=upgrade --expected-plan=...` |
| Downgrade | Select a lower configured plan | `--stage=downgrade` requires both current and pending plan matches; no early entitlement assumption |
| Cancel at cycle end | Schedule cancellation | `--stage=cancel-scheduled` requires `cancelAtEndOfCycle=true` while current access remains verified |
| Cancellation | Allow contract to end | `--stage=canceled` requires no active contract; paid features fail closed in enforce test |
| Reinstall | Reinstall and select a plan | `--stage=reinstall` requires fresh trusted connection and current recognized plan |
| Recovery | Select an active plan after denial | `--stage=recovery` restores only the mapped entitlements |
| Usage | Generate one committed ready SVG | `--stage=usage` requires the configured meter and minimum Partner API usage quantity |

## Promotion gates

- Do not change the approved public recurring prices, trials, or feature
  disclosures without a new owner approval.
- Do not check the listing option for charging outside Shopify Billing.
- Do not enable production enforcement from the private-plan happy path alone.
- Staging must also prove denial, upgrade recovery, cancellation, and reinstall.
- Production needs a separately scoped Partner API client and separate
  environment configuration.
- Usage billing is not accepted until one real App Events API event, durable
  retry/dead-letter recovery, a billable Dev Dashboard log, and Partner API
  usage reconciliation pass. Shopify's `202` acknowledgement is receipt only.

## Shopify references

- [Shopify App Pricing](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing)
- [Public and private plans](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing/plans)
- [Active Subscription Partner API](https://shopify.dev/docs/api/partner/latest/active-subscription)
- [App Events API](https://shopify.dev/docs/api/app-events)
- [Set up usage charges](https://shopify.dev/docs/apps/launch/billing/shopify-app-pricing/subscription-billing/setup-usage-charges)
- [App review billing tests](https://shopify.dev/docs/apps/launch/app-store-review/pass-app-review#test-your-apps-billing-system)
