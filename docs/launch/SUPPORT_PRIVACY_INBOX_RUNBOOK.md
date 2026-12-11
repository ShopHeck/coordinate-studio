# Coordinate Studio support and privacy inbox runbook

**Mailbox:** `shopheckllc@gmail.com`  
**Owner:** Shop Heck LLC  
**Prepared:** August 3, 2026  
**Status:** Accepted August 12, 2026. Monitored mailbox access, subject-only
provider routing filters, Shopify sender allowlisting, synthetic routing, a
safe monitored reply, and a separately acknowledged backup on-call path pass.

The public Support, Privacy, Terms, and Data Access and Deletion pages route
merchant questions to this mailbox. Never ask a merchant or customer to email
passwords, API credentials, identity documents, full payment data, private
coordinates, or complete order records.

## Required mailbox routing

Create these mailbox labels and filters without forwarding messages outside
Shop Heck LLC:

| Label | Match | Initial response target | Escalation |
| --- | --- | ---: | --- |
| `Coordinate Studio/Security` | Coordinate Studio plus security, breach, exposed, unauthorized, token, or credential | 1 business day | Immediate owner alert; contain first |
| `Coordinate Studio/Privacy` | Coordinate Studio plus privacy, delete, deletion, redact, access request, data request, or GDPR/CCPA | 1 business day | Record in owner-only privacy queue after authority verification |
| `Coordinate Studio/Production` | Coordinate Studio plus SVG, engraving, wrong preview, job, production, or paid order | 1 business day | Pause affected production path when integrity is uncertain |
| `Coordinate Studio/Billing` | Coordinate Studio plus billing, plan, subscription, charge, upgrade, downgrade, or cancel | 2 business days | Verify Shopify canonical subscription; never trust redirect parameters |
| `Coordinate Studio/Support` | All other Coordinate Studio messages | 3 business days | Standard support triage |

Do not auto-delete, auto-forward, or mark privacy/security messages complete.
Keep Shopify review mail from `noreply@shopify.com` allowed through spam and
mail-routing controls.

## Accepted Gmail filter boundaries

The provider filters match specialist terms in the **subject only**. This
prevents a safe synthetic body that says “no credential data” or “no payment
data” from being incorrectly routed as a Security or Billing incident.

- Security: `subject:("Coordinate Studio")` plus the security, breach,
  exposed, unauthorized, token, or credential subject terms.
- Privacy: `subject:("Coordinate Studio")` plus the privacy, delete, deletion,
  redact, access request, data request, GDPR, or CCPA subject terms.
- Production: `subject:("Coordinate Studio")` plus the production, engraving,
  export, SVG, order, job, failed, error, or webhook subject terms.
- Billing: `subject:("Coordinate Studio")` plus the billing, plan,
  subscription, charge, invoice, payment, usage, or allowance subject terms.
- Support: other `subject:("Coordinate Studio")` messages with all specialist
  subject terms excluded.

Gmail does not retroactively remove labels from older messages when a filter is
edited. Historical synthetic messages can therefore retain stale extra labels;
new test messages are the acceptance authority.

## Daily operating procedure

1. Review unread Security, Privacy, and Production labels first.
2. Acknowledge receipt without requesting sensitive material by email.
3. Verify the requester through the normal Shopify or Coordinate Studio
   authenticated context before disclosing, exporting, or deleting data.
4. Use the shop domain plus a non-sensitive request or order label for routing.
5. Move verified Shopify privacy work to `/dashboard/privacy`; the signed
   Shopify compliance event remains the authority for Shopify customer data.
6. Keep raw webhook bodies, access tokens, private coordinates, and buyer
   identity out of email and support notes.
7. Record the disposition, owner, next action, and due date in the private
   operational system.
8. Review privacy requests at 14, 21, and 27 days. A request is not complete
   while export, erasure, media purge, immutable-record review, or legal hold
   work remains.

## Launch acceptance test

Before submission, send synthetic messages from an account controlled by Shop
Heck LLC. Use no real customer or merchant data.

- [x] Security subject routes to `Coordinate Studio/Security` and produces an
      owner-visible notification.
- [x] Privacy/deletion subject routes to `Coordinate Studio/Privacy`.
- [x] Billing subject routes to `Coordinate Studio/Billing`.
- [x] Ordinary support subject routes to `Coordinate Studio/Support`.
- [x] Replies originate from the monitored mailbox and contain no sensitive
      material.
- [x] Shopify-domain mail is allowed and existing Shopify messages are received.
- [x] One backup owner can access the mailbox or documented on-call path.
- [x] The acceptance date and private evidence reference are recorded in
      `STAGING_SUBMISSION_REHEARSAL.md`.

Provider-side filter creation and synthetic receipt proof are external mailbox
actions. Do not mark this gate complete from the existence of this document.

August 12 provider evidence: the intended mailbox account was opened directly;
Security, Privacy, Production, Billing, and Support labels and subject-only
filters were created; Shopify-domain mail was configured to bypass spam
classification; and aggregate-only synthetic support, privacy, security, and
billing messages sent to the same monitored mailbox arrived under the expected
labels. The messages contained no merchant, customer, order, location, payment,
identity, or credential data. On August 12, the account owner confirmed that a
safe monitored reply was sent and a backup on-call path was acknowledged. The
messages remain the private evidence; no backup-person details are committed.
