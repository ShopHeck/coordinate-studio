# Shopify App Pricing acceptance

**Date:** July 29, 2026  
**Owner:** Shop Heck LLC  
**App:** Coordinate Studio  
**Public app ID:** `403999752193`  
**Review store:** `coordinate-studio-review.myshopify.com`  
**Installed Shopify Admin handle:** `coordinate-studio-1`  
**Status:** Meter created, Partner API authority restored, and one billable production event accepted; extended lifecycle hardening remains in `observe`

## Acceptance invariant

Shopify is authoritative for the subscription contract and merchant charge.
The redirect `plan_handle` is only a synchronization trigger. Coordinate
Studio grants entitlements only after the Partner API returns an active
subscription for the trusted public app GID and the server-owned Shopify shop
GID. Billing enforcement remains `observe` until the full lifecycle passes.

## September 15, 2026 enforcement preparation

- A scoped Vercel configuration read confirmed no `SHOPIFY_BILLING_ENFORCEMENT` override and no hidden production environment variables on the production project. The released source therefore uses its explicit `observe` default. No secret values were printed or changed.
- The new candidate bounds cached entitlement authority to 15 minutes and known cycle/trial boundaries. Enforced publish/export mutations recheck Shopify immediately; unavailable verification is retryable and fail-closed. Publication checks no longer depend on whether the authenticated caller uses an App Bridge header or a staff cookie.
- A synthetic-tenant staging database replay passed active access, scheduled cancellation before period end, denial at the period boundary, provider-outage denial, no-active-plan denial, recovery, and unknown-plan rejection. Temporary test data was cleaned up. The test uses the existing pinned Supabase CA with certificate verification enabled.
- These are **controlled provider-response fixtures against the real staging database**, not newly observed Shopify cancellation/frozen/past-due events and not charges. The August 18 successful Shopify billing event remains the live usage evidence. No actual subscription, public price, trial, usage rate, or production enforcement setting was changed in this rehearsal.
- Remaining before `enforce`: live no-charge Shopify decline/cancellation/reinstall/frozen or past-due evidence, allowance denial/recovery (including simultaneous exports and retries), and a fresh end-to-end billable-event reconciliation. Preserve the owner-approved public terms.
- Shopify's bundled Partner validator is pinned to `partner_2026-04.json.gz` and rejects `activeSubscription` even though it is documented in the current [2026-07 Partner API](https://shopify.dev/docs/api/partner/2026-07/active-subscription). The working GraphQL operation was not changed to accommodate the older validator. Current official docs, application tests, and existing live receipts are the appropriate evidence; the bundled-validator result is not recorded as a pass.

## August 5, 2026 live meter verification

- Shopify Support ticket `69353522` reported that the event-handle defect was
  repaired. The exact `production_ready_export` meter was then created with
  invoice label **Ready SVG export** and attached to all three approved plans.
- The recurring and usage terms remain exactly $39/50/$0.35, $99/300/$0.25,
  and $249/1,500/$0.15, each with a 14-day trial.
- A fresh Studio contract was approved on the organization-owned review store.
  The Partner API accepted the production credential but returned GraphQL
  extension code `500` with the redacted message `Unexpected system error` for
  `activeSubscription`. The app now classifies this as a Shopify internal error
  without logging credentials or raw provider data.
- Shopify's live App Events token endpoint returned `access_token` and
  `token_type` without the documented `expires_in` and `scope` fields. The
  adapter accepts both shapes and uses a conservative five-minute cache when
  expiry is absent.
- A real private SVG export produced one internal event and Shopify accepted
  the App Event with HTTP `202`. Dev Dashboard rejected the corresponding App
  Billing Event with `PERIOD_CLOSED` because the 14-day trial has no current
  billing cycle. This is transport acceptance, not billable-usage acceptance.
- Four diagnostic exports were reconciled to `VOIDED` with four immutable audit
  records and `SHOPIFY_BILLING_PERIOD_CLOSED`; they are excluded from merchant
  usage and cannot be replayed as charges.
- A no-trial, review-store-only private acceptance plan or the end of the
  current trial is required before the final billable event can be proven.
- Billing enforcement remains `observe`.

## August 11, 2026 authority refresh

- All three Shopify-hosted plan descriptions were replaced with the six factual
  v1 features and verified after a merchant-facing reload. Prices, trials,
  product/export allowances, and usage rates did not change.
- The latest scripted Active Subscription refresh fails with
  `SHOPIFY_PARTNER_API_AUTH_DENIED`. No credential value was printed, exported,
  or changed. The earlier provider `500` remains historical evidence; current
  acceptance requires a newly authorized scoped credential.
- Enforcement remains `observe`, and a successful asynchronous App Billing
  Event is still required after a billable cycle exists.

## August 12, 2026 production acceptance refresh

- A production billing-worker run restored the authoritative Partner API
  projection for the review store. Shopify reports the Studio contract as
  `TRIALING`, with no end-of-cycle cancellation and no synchronization error.
- A new committed production SVG export emitted exactly one
  `production_ready_export` usage event. Delivery completed on the first
  attempt without a dead letter or transport error.
- That delivery does not complete billable acceptance. The 14-day trial still
  has no billable cycle, so the asynchronous Dev Dashboard App Billing Event
  receipt remains the required evidence before enforcement can move beyond
  `observe`.
- Partner API authority is therefore closed as a submission gate; the billable
  App Billing Event and the remaining provider-state lifecycle cases remain
  open.

## August 18, 2026 billable event acceptance

- The review store's public Studio contract is now `ACTIVE`; its 14-day trial
  has ended and Shopify verifies the `production_ready_export` meter.
- A new committed private SVG version for bracelet order `#1002` delivered one
  new idempotent usage event. The embedded billing view advanced from 0 to 1 of
  300 included exports after an authoritative refresh.
- Shopify Dev Dashboard shows the corresponding **App billing event** as
  **Success / OK**, with billing result code `SUCCESS`, value `1`, and exact
  event handle `production_ready_export` for the review store. This closes the
  asynchronous billable-event acceptance gate; the earlier `PERIOD_CLOSED`
  receipt remains retained as historical negative-path evidence.
- Billing enforcement remains `observe` until cycle-end cancellation,
  frozen/past-due denial, allowance denial/recovery, and reinstall recovery are
  exercised. Those cases are launch hardening, not Shopify listing-submission
  prerequisites.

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
  names and the approved factual product/export features. Staff, location, and
  kiosk promises are excluded from v1 until those workflows ship.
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

Those July 31 prices are now historical account evidence rather than the launch
contract. On August 1, the owner approved $39/$99/$249 monthly prices,
50/300/1,500 included exports, and $0.35/$0.25/$0.15 additional-export rates.
The repository implements the revised terms and a fail-safe included-allowance
cap when the verified subscription lacks the export meter. The three hosted
recurring prices and listing disclosures were saved and verified after reload.
The meter was retried and failed again with `Error creating event handle`, so
usage configuration remains required before repeating full acceptance.

On August 3, the approved meter was retried from the existing Starter plan with
invoice name `Ready SVG export` and exact internal handle
`production_ready_export`. Shopify again returned `Error creating event handle`
before the usage price or included units could be saved. The recurring plan was
not changed. The credential-free packet in
`SHOPIFY_APP_PRICING_SUPPORT_ESCALATION_2026-08-03.md` was sent to Shopify
Partner Support on August 3; a live advisor is investigating and has been asked
for a case/reference number.

Later on August 3, the organization-owned review store exercised the revised
public plans through Shopify's hosted no-charge approval surface:

- Declining Scale left the verified Studio plan unchanged.
- Approving Scale refreshed the embedded app to Scale and 1,500 exports.
- Approving Starter refreshed the embedded app to Starter and 50 exports.
- Approving Studio and selecting **Refresh verified plan** restored Studio and
  300 exports.

These public upgrade, downgrade, decline, and recovery paths required neither
support nor reinstall. The specialist accepted the meter failure for a backend
investigation using the app ID, organization ID, and reproduction timestamp.
Shopify will email the ticket ID and transcript to `shopheckllc@gmail.com` when
the chat closes. The meter, cycle-end cancellation, canceled/frozen/past-due,
allowance denial/recovery, and billable usage cases remain open.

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
