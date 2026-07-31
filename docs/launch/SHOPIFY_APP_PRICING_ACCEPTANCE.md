# Shopify App Pricing acceptance

**Date:** July 29, 2026  
**Owner:** Shop Heck LLC  
**App:** Coordinate Studio  
**Public app ID:** `403999752193`  
**Review store:** `coordinate-studio-review.myshopify.com`  
**Installed Shopify Admin handle:** `coordinate-studio-1`  
**Status:** No-charge Shopify contract and Partner API verification active in Development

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
     --expected-plan=studio
   ```

10. Verify the embedded billing card reports the same plan and an active or
    trialing state.

The harness refuses production, requires `observe`, binds the request to the
existing active Shopify connection, queries the Partner API once, rejects an
unknown or mismatched plan handle, and only then stores the allowlisted
subscription projection.

## Lifecycle acceptance matrix

| Case | Shopify action | Required Coordinate Studio result |
|---|---|---|
| First acceptance | Select the authorized no-charge plan | Welcome redirect, Partner API active contract, recognized plan |
| Refresh | Use **Refresh verified plan** | Same active contract; no duplicate authority or usage |
| Upgrade | Select a higher configured plan | Verified entitlement increase after Partner API sync |
| Downgrade | Select a lower configured plan | Pending update shown; no early entitlement assumption |
| Cancel at cycle end | Schedule cancellation | `cancelAtEndOfCycle` shown while current access remains verified |
| Cancellation | Allow contract to end | Partner API returns no active contract; paid features fail closed in enforce test |
| Reinstall | Reinstall and select a plan | Fresh trusted connection; no stale subscription authority |
| Recovery | Select an active plan after denial | Partner API sync restores only the mapped entitlements |

## Promotion gates

- Do not create public plans until monthly/yearly prices, trial policy,
  overage policy, refund language, and the Starter/Studio/Scale feature matrix
  are approved.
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
