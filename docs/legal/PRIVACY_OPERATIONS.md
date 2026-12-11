# Coordinate Studio privacy operations

**Owner:** Shop Heck LLC  
**Operational contact:** `shopheckllc@gmail.com`  
**Last reviewed:** 2026-07-29

This is the editable engineering and operations contract behind the public
Privacy Policy. It is not legal advice. Counsel must review the public policy,
merchant terms, retention bases, and cross-border processing before App Store
submission. The Shopify questionnaire was truthfully completed on August 1,
2026; completion is not counsel approval or Shopify approval.

## Invariants

1. Verify the raw Shopify webhook HMAC before parsing or using any body field.
2. Derive tenant authority from the verified shop domain and the permanent
   server-side connection. Never accept tenant authority from the body.
3. Do not store raw compliance webhook bodies, customer email, or phone.
4. Hash customer/order subject references before adding them to compliance
   evidence.
5. Treat Shopify as authoritative for buyer identity, checkout, payment,
   fulfillment, and the original customer request.
6. A `200` acknowledgement means the signed event was safely accepted or was a
   harmless duplicate. It does not permit the operator to mark an unfinished
   erasure complete.
7. Immutable production snapshots are never silently mutated. If one is in
   scope, the request remains `REVIEW_REQUIRED` or is placed on a dated legal
   hold until deletion or a valid retention basis is confirmed.

## Shopify request flow

```mermaid
flowchart LR
  A["Signed Shopify privacy event"] --> B["Verify HMAC on raw bytes"]
  B -->|invalid| C["401; no parse or persistence"]
  B -->|valid| D["Validate topic, shop header, payload shop, and shop ID"]
  D --> E["Resolve server-side tenant and connection"]
  E --> F["Deduplicate webhook ID"]
  F --> G["Persist hashed request evidence only"]
  G --> H{"Topic"}
  H -->|data request| I["No match: complete; match: owner export queue"]
  H -->|customer redact| J["Remove mutable buyer fields; review retained production snapshot"]
  H -->|shop redact| K["Revoke credentials, delete identities, archive links; queue media/record purge"]
  I --> L["30-day due date + audit"]
  J --> L
  K --> L
```

The public endpoint is
`POST /api/webhooks/storefront/shopify/compliance`. The app-specific
subscriptions are declared in both Shopify TOML files for:

- `customers/data_request`
- `customers/redact`
- `shop/redact`

The owner-only queue is `/dashboard/privacy`. Its API boundaries are:

- `GET /api/v1/privacy/requests`
- `PATCH /api/v1/privacy/requests/:requestId`

Completion, erasure confirmation, and legal hold actions require the current
request version and literal confirmation. Legal holds require a reason and a
future review time.

## Data inventory and retention schedule

| Data class | Purpose | Live-system period | End-of-period action | Enforcement status |
|---|---|---:|---|---|
| Raw Shopify compliance body | Locate request scope | 0 days | Process in memory; never persist | Code-enforced |
| Shopify OAuth access/refresh credentials | Store connection | Until disconnect/uninstall/redact | Blank ciphertext, expiry, and scopes immediately | Code-enforced |
| Shopify merchant identities | Embedded authorization | Until verified shop redaction | Delete matching identities | Code-enforced |
| Compliance evidence | Prove receipt, action, and deadline | 24 months after completion | Delete evidence while preserving monthly aggregate metrics | Staging scheduled; real-event rehearsal and production pending |
| Unpurchased guest design/location | Customer draft recovery | 90 days after inactivity | Delete project, elements, guest session, and unreferenced cart state | Staging scheduled; synthetic expiry rehearsal and production pending |
| Approved but unordered storefront design | Cart recovery and support | 90 days after expiry | Delete session/project if no order reference exists | Staging scheduled; synthetic expiry rehearsal and production pending |
| Completed design/location snapshot | Production correction and dispute window | 180 days after completion | Delete the entire immutable item/job/file record; retain typed non-sensitive line summary and accounting order | Staging scheduled; synthetic expiry rehearsal and production pending |
| Minimal accounting/order summary | Tax, accounting, fraud, dispute | Up to 7 years when applicable | Delete after legal/accounting period | Legal basis and runner pending |
| Mirrored Shopify product media | Accurate 1:1 product preview | Connection lifetime plus active production need | Delete through the Storage API, then delete render/media/source metadata | Staging Storage deletion accepted; real-event rehearsal and production pending |
| Application audit records | Security and change accountability | 24 months unless incident/legal hold | Delete after tenant-wide legal-hold check | Staging scheduled; legal-hold rehearsal and production pending |
| Backups | Disaster recovery | Rolling provider period, target 35 days | Expire automatically; no restore to production without replaying deletions | Provider setting and restore drill pending |

The final three status values above matter: a documented target is not the same
as a verified production control. The 9/9 questionnaire remains a draft until
submission, and Shopify protected-data approval remains blocked until each
pending item is implemented and rehearsed on staging.

## Request dispositions

| Status | Meaning |
|---|---|
| `RECEIVED` | Event is recorded but no terminal action is asserted |
| `REVIEW_REQUIRED` | A merchant export, storage purge, snapshot separation, or operator verification remains |
| `COMPLETED` | No matching data existed or an authorized operator explicitly confirmed the required export/erasure |
| `LEGAL_HOLD` | A specific retention basis and future review date are recorded |
| `FAILED` | Processing failed and requires retry/remediation |

## Incident and request handling

1. Do not ask anyone to email secrets, identity documents, full order records,
   or private coordinates.
2. Verify requester identity and tenant/shop authority through the normal
   authenticated channel.
3. Use request ID and shop domain for support routing; keep sensitive evidence
   inside the owner-only queue.
4. Escalate a suspected unauthorized disclosure immediately, preserve
   security logs, rotate affected credentials, and assess notification duties.
5. Never restore a deleted record from backup without replaying the deletion
   ledger before the restored system accepts traffic.
6. Review open requests daily. Escalate at 14 days, 21 days, and 27 days; an
   overdue request is a launch/incident severity issue.

## Durable worker operations

`DurableJob` is a PostgreSQL-backed queue. Each job has a unique idempotency
key, bounded attempts, exponential retry time, and a short UUID lease.
Workers claim with `FOR UPDATE SKIP LOCKED`; expired leases may be reclaimed,
and exhausted jobs enter `DEAD_LETTER` with a stable non-sensitive error code.
Vercel invokes `GET /api/internal/workers/privacy` daily in UTC and supplies
`Authorization: Bearer <CRON_SECRET>`. The route rejects absent, weak, or
incorrect secrets before scheduling or leasing work. Duplicate and overlapping
cron deliveries are expected and safe.

The worker performs these jobs:

1. `PRIVACY_EXPORT` builds deterministic JSON from server-scoped internal
   order IDs, uploads it to the private `privacy-exports` bucket, records SHA-256
   and byte length, and leaves delivery confirmation with the owner.
2. `STOREFRONT_MEDIA_PURGE` removes object paths through the Supabase Storage
   API before deleting render profiles, mockups, media rows, mappings, sync
   runs, and design sessions. SQL never deletes from `storage.objects`.
3. `RETENTION_GUEST_DRAFTS` removes eligible 90-day guest drafts only when no
   order or live cart references them.
4. `RETENTION_PRODUCTION_RECORDS` stops for any tenant with a legal hold,
   removes private production files, creates non-sensitive line summaries,
   then deletes whole immutable item/job records and redacts order contact data.
5. `RETENTION_PRIVACY_EVIDENCE` removes expired export objects, aggregates
   24-month completed request counts, and deletes old request/audit evidence.

Development acceptance uses disposable tenant fixtures and verifies that no
fixtures or Storage objects remain. Staging now has a separately scoped
`CRON_SECRET`, the worker migrations, private Storage smokes, and a hosted
authorization check. Before enabling a production schedule, inspect and
rehearse staging dead letters, run real Shopify privacy deliveries, and perform
the backup deletion-replay drill.

## Launch gates

- Apply the migration to production through the normal credential-injected
  migration workflow. Development and staging migrations, RLS, and browser-role
  revocation are accepted.
- Exercise valid, invalid-HMAC, duplicate, cross-shop, large-ID,
  customer-redaction, and shop-redaction events. The development flow passes;
  repeat on staging and with real Shopify delivery logs.
- Apply the durable-worker migrations to production and rehearse real events in
  staging; development flows and staging database/Storage boundaries pass.
- Configure a distinct `CRON_SECRET` in production. Staging already proves one
  authenticated hosted delivery and one rejected delivery.
- Confirm Supabase backup duration and execute the isolated restore plus
  deletion-ledger replay in `docs/launch/DISASTER_RECOVERY_RUNBOOK.md`.
- Obtain legal review of Privacy Policy, Terms, merchant DPA, legal bases, and
  seven-year accounting retention.
- Active production app version `coordinate-studio-production-2-rc` contains
  the config-managed compliance subscriptions, and Shopify's common-error gate
  passes the configuration/HMAC boundary.
- All three official Shopify CLI sample topics return HTTP 200 on the isolated
  staging deployment. This verifies the endpoint only; Shopify documents that
  CLI samples do not verify subscriptions, so retain the active-version evidence
  separately and record genuine customer/shop outcomes when Shopify sends them.
