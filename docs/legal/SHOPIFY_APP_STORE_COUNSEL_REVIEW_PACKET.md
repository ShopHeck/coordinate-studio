# Coordinate Studio Shopify App Store counsel review packet

**Prepared:** August 3, 2026  
**Business:** Shop Heck LLC  
**Product:** Coordinate Studio  
**Status:** Ready for qualified legal review; not legal approval

## Review objective

Approve or revise the public launch terms and the merchant data-processing
contract before Coordinate Studio is submitted to the Shopify App Store. The
review must cover the actual product boundaries and retention controls, not a
generic SaaS template.

## Public documents to review

- `app/privacy/page.tsx` — Privacy Policy
- `app/terms/page.tsx` — Terms of Service
- `app/support/page.tsx` — support promises and response targets
- `app/data-deletion/page.tsx` — access, correction, and deletion instructions

## Operational and contractual documents

- `docs/legal/PRIVACY_OPERATIONS.md`
- `docs/legal/MERCHANT_DATA_PROCESSING_TERMS_DRAFT.md`
- `docs/launch/DISASTER_RECOVERY_RUNBOOK.md`
- `docs/launch/SUPPORT_PRIVACY_INBOX_RUNBOOK.md`
- `docs/engineering/SHOPIFY.md`

## Product facts counsel should preserve

- Shopify is authoritative for connected-store checkout, payment, customer
  records, fulfillment, refunds, and app billing.
- Stripe is limited to Shop Heck LLC's separate direct retail catalog and does
  not bill Shopify merchants or process connected-store orders.
- The Shopify order projection excludes buyer name, email, phone, billing
  address, and shipping address.
- Coordinates, place labels, personalization, approvals, and immutable
  production snapshots can still be sensitive personal data.
- Raw Shopify compliance bodies are verified and processed in memory, not
  retained.
- Generated production SVGs remain operator-reviewed; the app does not control
  engraving machines.

## Decisions requiring counsel sign-off

1. Shop Heck LLC legal name, service address, governing law, venue, and notice
   method.
2. Liability cap, warranty disclaimer, indemnity, acceptable-use remedies, and
   merchant production/machine responsibilities.
3. Controller/processor and business/service-provider language by applicable
   jurisdiction.
4. Legal bases and exact retention periods for production disputes, tax and
   accounting summaries, fraud/security records, audit evidence, and legal
   holds.
5. Whether the current 90-day draft, 180-day production, 24-month evidence, and
   up-to-seven-year accounting periods are defensible and accurately described.
6. International-transfer language and transfer mechanisms for Shopify,
   Supabase, Vercel, Stripe, and Mapbox.
7. Subprocessor legal entities, processing locations, notice procedure, and
   objection/change process.
8. Security-incident notice standard, recipient, content, and contractual time
   window.
9. Data-subject request verification, merchant/customer routing, and any
   jurisdiction-specific deadlines beyond Shopify's 30-day app obligation.
10. Backup deletion language, including the rule that deletion-ledger replay
    occurs before a restored environment serves traffic.
11. Terms-change, pricing-change, suspension, termination, export, and data
    return/deletion procedures.
12. Required accessibility, consumer-protection, export-control, sanctions,
    age, or industry restrictions for personalized engraving workflows.

## Requested deliverable

Counsel should return:

- approved redlines for every public document and the merchant data-processing
  terms;
- a completed subprocessor schedule;
- a retention/legal-hold decision table;
- the approved business address, governing law, venue, and notice language;
- a list of any operational controls required before launch; and
- written confirmation that the final public versions may be used for Shopify
  App Store submission.

Record the review date, reviewer, document versions, and private approval
reference in the submission evidence record. Do not commit privileged advice or
personal legal contact details to this repository.

