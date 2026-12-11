# Coordinate Studio: approval to first paying merchants

App Store approval and visibility verified: September 15, 2026. Merchant-activation production release, staging credential recovery, and authenticated onboarding verified: September 16, 2026.

## Confirmed launch status

- Shopify Partner Dashboard: **Published**.
- Listing visibility: changed from Limited visibility to **Fully visible** after the owner explicitly approved the change. Shopify confirms the listing can be found in search and app recommendations by all merchants.
- Listing: [Coordinate Studio on the Shopify App Store](https://apps.shopify.com/coordinate-studio).
- Protected customer data: **Approved Sep 15, 2026**, for Store management. The optional name, email, phone, and address fields remain unrequested.
- Public listing: Install button, four product/workflow images, English copy, pricing, usage tiers, trial disclosures, support resources, and launch date are present. It currently has zero reviews.
- Production public preflight: **22/22 passed** on September 16 after the merchant-activation release, including public resources, protected worker endpoints, and integration configuration checks.
- Existing review-store App Home: securely connected, Studio active, two published products, one export of 300 included, and the verified additional-export meter. This is an existing development store, not a new paying-merchant acceptance or revenue receipt.
- Production is on `dpl_CEMpcM7qncBvJQEZJWVgF5u9hYfP`, source fingerprint `2b9626e998a473d0e17e73d0e435804c3c86c26d90a32bfab23d817d98c0ff6d` across 317 files. The merchant homepage, setup guide, and authenticated checklist are live. The first promotion was rolled back for a billing display issue; the corrected build passed live automatic and explicit plan refresh. See the [release and rollback record](MERCHANT_ACTIVATION_RELEASE_2026-09-15.md).

The visibility setting is confirmed. Search ranking and search-engine indexing were not measured in this check.

The September 4 `shopify-submission-evidence.json` is retained as the historical submission snapshot. Its pending review-completion field reflects that date. Use this plan and `shopify-launch-status.json` for the current approval and visibility evidence.

## Next objectives, in execution order

| Priority | Objective | Concrete deliverable | Done when |
| --- | --- | --- | --- |
| 1 | Verify billing for paying merchants | Current production enforcement evidence; controlled lifecycle and usage replay | Declined, cancelled, expired, and frozen subscriptions cannot publish/export without valid authority; permitted activity still works; retries never create a second billable event |
| 2 | Convert visitors into successful installations | Merchant-focused homepage, Install on Shopify CTA, clear pricing and setup guide | App Store Website link leads to a useful merchant page; installation starts from Shopify; first-product setup completes on desktop and mobile |
| 3 | Activate the first five independent merchants | Guided setup playbook and private cohort tracker | Five consenting merchants each publish a calibrated product and complete an approved design through a reviewed SVG |
| 4 | Learn which merchants will pay and stay | Trial-to-paid and support-cost measurements | At least three real paid subscriptions are verified after trial; active subscriptions, collected revenue, fees, and costs are recorded separately |

The cohort counts are initial targets, not existing traction or a revenue forecast. Use actual behavior to revise them.

### Implementation progress — September 15–16

- Objective 1: verified that production has no enforcement override and still uses the released `observe` default. Hardened the candidate's fresh subscription checks, cached authority bounds, staff-cookie publication authorization, and transactional product cap. Controlled provider-response tests passed against the staging database. Real provider lifecycle, concurrent export, and fresh billing-event acceptance still precede `enforce`.
- Objective 2: merchant homepage, approved pricing, install CTA, first-product guide, and server-derived setup checklist are live after the owner's September 16 publish approval. A billing-panel display failure in the first promotion was caught, rolled back, corrected, and reverified. The final build passes 199 unit tests, 18 page tests, 31 staging checks, and 22 production checks. Production App Home correctly shows the active Studio plan, successful plan refresh, and 6 of 7 setup steps with the manual storefront check remaining. Prices and billing mode are unchanged. A newly installed independent merchant's full activation remains separate work.
- Objective 3: the [first-five-merchant playbook and blank cohort tracker](FIRST_MERCHANT_PLAYBOOK.md) are ready. No outreach was sent, merchant charges approved, or activation/revenue outcomes claimed.

## Objective 1: revenue verification

The approved public pricing was verified from the live App Store page, including its expanded usage-price sections:

| Plan | USD per billing cycle | Published products | Included ready SVG exports | Additional export | Trial |
| --- | ---: | ---: | ---: | ---: | --- |
| Starter | $39 | 3 | 50 | $0.35 | 14 days |
| Studio | $99 | 25 | 300 | $0.25 | 14 days |
| Scale | $249 | 100 | 1,500 | $0.15 | 14 days |

The App Store page says recurring and usage charges are billed every 30 days. Keep this pricing contract intact while collecting initial usage and support-cost evidence.

A scoped production Vercel configuration check found no enforcement override or hidden production variables. The released source therefore uses the explicit `observe` default, which does not deny restricted actions. No production setting was changed. A visible active plan and meter do not prove that an ineligible account is blocked.

Execution checklist:

1. Completed: inspect production enforcement configuration without printing secret values. Repeat after the deliberately authorized enforcement release.
2. Complete the remaining lifecycle replay on an organization-owned development store using Shopify's no-charge plan controls. Cover declined first approval, scheduled and completed cancellation, expired/frozen or past-due authority, recovery, product/export allowance denial, and duplicate usage-event delivery.
3. Verify the canonical provider state and server-side denial/recovery for each case. Preserve prior valid plan state when a change is declined.
4. Reconcile one new committed export with exactly one successful Shopify App Billing Event. Distinguish API transport acceptance from Shopify's asynchronous billing decision.
5. Once the evidence passes, apply production `enforce` through the scoped deployment workflow and verify entitled actions and ineligible denials on the deployed build.
6. Verify scoped production worker/alert test access; the September 4 local `prod` mirror was missing those credentials even though production health showed the integrations configured. Use existing provider/scoped access and never copy development secrets into production.

Existing evidence: [billing acceptance](SHOPIFY_APP_PRICING_ACCEPTANCE.md) and [pricing contract](SHOPIFY_APP_PRICING_LAUNCH_CONTRACT.md). Neither a no-charge development contract nor an active trial is counted as collected revenue.

## Objective 2: merchant acquisition and onboarding sprint

Before this release, the September 15 live homepage primarily offered **Start a design** and **Open operator workspace**, lacked a direct Shopify installation CTA, and exposed internal engineering terms in acquisition copy. The September 16 production increment replaces that entry experience while preserving the existing workspaces.

Implemented and live September 16:

- Primary CTA: **Install on Shopify**, linked to the verified App Store listing.
- Secondary CTA: **See how it works**, using a public-safe workflow demonstration or the setup guide.
- Merchant headline and supporting copy focused on location personalization, customer-approved previews, and engraving-file preparation.
- The three approved plans, included allowances, overage disclosures, and trial terms from the existing pricing source.
- A clear first-product path: install → choose a plan → import one product → measure and calibrate → enable the app block → approve a test design → review its production file.
- Existing direct-design and operator routes remain available through clearly labeled secondary navigation.
- Setup progress based on actual saved state. The existing review store has two ready products and now displays six completed steps with the storefront check explicitly unverified, rather than presenting every stage as current.
- A customer-support link visible during setup and a brief troubleshooting section for variant media, calibration, theme-block placement, and delayed paid-order delivery.

Acceptance: a merchant can reach Shopify installation from the homepage in one click, understand the billed offer, and identify the next incomplete setup step without entering a store domain, API key, or separate Coordinate Studio login. Verify mobile at 390×844, keyboard navigation, links, and the existing designer/operator contracts before deployment.

## Objective 3: first-merchant playbook

Start with stores already selling engraved jewelry, coordinate gifts, or similar personalized products and handling their own engraving production. They have the clearest need for both shopper previews and production files.

For each consenting pilot merchant:

1. Agree on one suitable product and one variant; obtain its source photo and the merchant's measured engraving area through the app.
2. Have the merchant install from the public listing and select the appropriate existing trial plan.
3. Guide product import, safe margins, calibration, and publishing. The merchant checks the preview against the physical item.
4. Enable the app block on the intended product template. Do not change unrelated live product templates.
5. Use a public landmark or synthetic location for the test; confirm the correct variant, spelling, coordinates, safe area, and preview approval.
6. Complete the supported test checkout in a test environment. Any actual merchant charge requires the merchant's own approval.
7. Verify the paid design reaches the operator queue and produces the expected private SVG. Check dimensions and content before engraving.
8. Record the first point of confusion, setup duration, support time, and whether the merchant would continue on the selected paid plan.

Keep merchant contact information in the appropriate private CRM, not this repository. Do not copy customers' addresses, coordinates, payment details, design content, or signed URLs into launch analytics.

## Measurement and exit criteria

Start with a small private tracker; add automated reporting after the event meanings are stable.

| Metric | Definition |
| --- | --- |
| Installations | New merchant stores with a completed Shopify installation |
| Activated stores | Installed stores with a published calibrated product and enabled storefront designer |
| Time to activation | Elapsed time from installation to the first usable personalized product |
| Production success | Approved paid design reaches one production job and a usable SVG |
| Trial-to-paid conversion | Completed trial cohort members with a verified paid subscription divided by the completed trial cohort |
| Recurring run rate | Monthly-plan value of active paid subscriptions; excludes trials, test stores, and usage |
| Collected revenue | Provider-confirmed charges actually collected, tracked separately from subscription state |
| Contribution | Revenue less applicable provider fees, hosting/storage/Mapbox costs, and attributed support cost |
| Retention | Activated merchants who return and continue using the workflow in later weeks |

Do not add paid acquisition spend until activation, billing enforcement, and production success are measured. Shopify approval and full visibility do not predict conversion or profitability. Revisit plan prices using measured usage and support cost rather than changing the approved plans at launch.

## Draft launch message — prepared, not sent

> Coordinate Studio is now available on the Shopify App Store. Let shoppers personalize engraved products with meaningful locations, approve a product preview, and carry the paid design into an operator-reviewed SVG workflow. Import selected products, calibrate their engraving areas, and keep checkout in Shopify. Plans start at $39 per 30-day billing cycle with a 14-day trial; usage charges apply. See the workflow and plans: https://apps.shopify.com/coordinate-studio

Use the App Store listing's existing product/workflow images when drafting public materials. Customer endorsements, revenue claims, review requests, outreach, and case studies need real supporting evidence and the appropriate merchant permission.

## Parallel operational work

Qualified review of the privacy/terms language and a Supabase provider restore with deletion replay remain open in the prior operations record. Track these alongside the first-merchant sprint. Shopify's approval closes the review gate, not these independently tracked tasks.

AI Design Director, kiosk mode, new marketplaces, and major new product categories remain later experiments until activation and merchant demand justify them.

## References

- [Shopify app listing visibility](https://shopify.dev/docs/apps/launch/distribution/visibility)
- [Shopify app marketing](https://shopify.dev/docs/apps/launch/marketing)
- [Live app listing](https://apps.shopify.com/coordinate-studio)
- [Merchant setup guide](https://studio.ourcoordinates.com/merchant-setup)
