# Shopify App Pricing meter support escalation

**Prepared:** August 3, 2026  
**Owner:** Shop Heck LLC  
**App:** Coordinate Studio  
**Public app ID:** `403999752193`  
**Status:** Ticket `69353522` repaired meter creation; Partner API 500 and trial-cycle billing validation remain open

## Escalation record

The owner authorized the escalation on August 3, 2026. The credential-free
packet below was sent through Shopify Partner Help and a live Support Advisor
joined the conversation. The advisor confirmed a transfer to a specialist with
deeper Partner Dashboard access. Support was asked to investigate the app-wide
meter-creation failure without changing the three recurring plans and to
provide a case/reference number. Coordinate Studio remains in billing `observe`
mode while the specialist investigation is open.

Specialist Juan C confirmed the issue is being taken for investigation with
the public app ID, Partner organization ID, and reproduction timestamp. Support
will send the ticket ID and full transcript to `shopheckllc@gmail.com` when the
chat closes. No screenshot or secret-bearing attachment was uploaded; the exact
error, meter fields, app ID, organization, store context, and timestamp were
supplied in text.

This packet contains no credentials, access tokens, customer data, private
locations, or webhook payloads. Do not add any of those items to the ticket.

## August 5 follow-up evidence

Support advised that the meter issue should be fixed. Coordinate Studio then
created `production_ready_export` successfully and attached the approved terms
to Starter, Studio, and Scale. The original event-handle defect is resolved.

Two separate Shopify-side acceptance conditions remain:

1. `activeSubscription` reaches the Partner API with an accepted production
   credential but returns GraphQL extension code `500` and the redacted message
   `Unexpected system error`.
2. A real `production_ready_export` App Event receives HTTP `202`, but the
   corresponding App Billing Event is `ERR` with result code `PERIOD_CLOSED`
   because the current public Studio test contract is inside its 14-day trial
   and has no current billing cycle.

Ask Support whether the Partner API 500 is part of the same rollout and confirm
the supported way to test a usage meter during a trial. Coordinate Studio will
otherwise use a no-trial, review-store-only private acceptance plan or wait for
the trial to end. Do not remove the launch plans' approved 14-day trials merely
to force this test.

## Requested outcome

Ask Shopify to determine why the App Pricing editor rejects a valid usage event
handle before any tiers can be saved, or to enable the account/app capability
needed to create it.

## Ticket subject

`App Pricing rejects valid usage meter handle for public app 403999752193`

## Ticket body

Coordinate Studio uses Shopify App Pricing for all merchant app charges. Its
three public monthly plans are saved and visible at $39, $99, and $249 with
14-day trials and development-store testing enabled.

We need one usage meter with these values:

- Invoice name: Ready SVG export
- Internal event handle: `production_ready_export`
- Starter: 50 included per month, then $0.35 each
- Studio: 300 included per month, then $0.25 each
- Scale: 1,500 included per month, then $0.15 each

The handle is 23 characters, lowercase, and uses the same underscore format as
Shopify's documented examples. The App Events implementation already emits the
exact case-sensitive `production_ready_export` value.

On August 3, 2026 we opened the existing Starter plan, selected **Add usage
meter**, chose **Add event handle**, entered `Ready SVG export` and
`production_ready_export`, and selected **Save**. The editor returned the
generic error `Error creating event handle`. No usage meter was created. The
same error occurred on earlier independent attempts before and after the public
plans were saved.

Please confirm whether this is an account-side defect, an app eligibility
restriction, or an undocumented event-handle constraint. If support can repair
or enable the meter, please preserve the exact internal handle because it is
already the idempotent production event contract in our application.

## Reproduction steps

1. In Partner Dashboard, open Coordinate Studio.
2. Open the English App Store listing.
3. Under **Pricing details**, choose **Manage**.
4. Open the public `starter` plan.
5. Under **Usage charges**, choose **Add**.
6. Select **Add event handle**.
7. Enter invoice name `Ready SVG export`.
8. Enter internal handle `production_ready_export`.
9. Select **Save**.
10. Observe `Error creating event handle`.

## Business and review impact

The application remains in billing `observe` mode. It does not advertise or
enforce overage billing, and the listing does not claim that overages are
active. A stale synthetic export event keeps the strict staging submission gate
at 30 of 31 checks until the matching Shopify meter exists and the event is
verified as billable in Dev Dashboard logs.

We will not enable production billing enforcement until Shopify accepts the
meter and the no-charge development-store lifecycle passes first approval,
decline, upgrade, downgrade, cancellation, reinstall, recovery, allowance, and
usage-event verification.

## Safe attachments

If Shopify requests evidence, attach only a cropped screenshot showing:

- the Coordinate Studio plan editor;
- the two non-secret meter fields above; and
- the `Error creating event handle` message.

Crop out account navigation, unrelated apps, browser tabs, bookmarks, and any
credential or customer information.
