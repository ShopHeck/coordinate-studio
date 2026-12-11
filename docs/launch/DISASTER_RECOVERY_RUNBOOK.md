# Coordinate Studio disaster recovery runbook

**Owner:** Shop Heck LLC  
**Applies to:** PostgreSQL, private Supabase Storage, Shopify connection state,
privacy/deletion evidence, production files, and durable jobs  
**Last reviewed:** August 11, 2026

The local technical rehearsal is recorded in
`DISASTER_RECOVERY_REHEARSAL_2026-08-01.md`. It validates the executable
recovery and deletion paths but does not replace a provider-backup clone.

This runbook is the required procedure for a non-production restore rehearsal
and a real recovery. It contains no credentials. Run every credential-bearing
command through the environment-scoped Infisical runner and keep provider logs
in the private release record.

## Current Supabase provider prerequisite

On August 11, the linked staging project reported no physical backups and PITR
disabled. Supabase's current **Restore to a New Project** beta is database-only,
requires a paid source project with physical backups, and creates another
billable project. Storage is not copied. Do not upgrade the source or create the
clone until the owner approves the displayed recurring cost. Once approved,
enable the provider prerequisite, wait for a usable backup, and follow the safe
restore rehearsal below.

## Recovery objectives

- **RPO:** no more than 24 hours of database changes for the initial public
  release. Shopify remains the source of truth for products, checkout, payment,
  customer identity, fulfillment, refunds, and cancellations.
- **RTO:** restore the application to a controlled read-only state within four
  hours; resume design creation and production exports only after every safety
  gate below passes.
- **Privacy invariant:** a restored system must replay all redaction and
  retention actions newer than the backup before it can accept traffic.
- **Production invariant:** never regenerate or release a production file from
  a snapshot whose tenant, paid order, approval, checksum, or deletion status
  has not been revalidated.

## Roles

| Role | Responsibility |
| --- | --- |
| Incident lead | Declares recovery, owns the timeline, and authorizes return to service |
| Database owner | Creates the isolated restore and validates schema/RLS |
| Privacy owner | Replays deletion and retention evidence before traffic |
| Shopify owner | Reconciles app installation, subscriptions, webhooks, orders, refunds, and cancellations |
| Production owner | Verifies immutable snapshots, private files, checksums, jobs, and QC state |

One person may hold multiple roles for the initial release, but every completed
step must record the operator and UTC timestamp.

## Safe restore rehearsal

1. Select a staging backup no older than 24 hours and record its provider ID and
   timestamp in the private evidence record. Never restore over production.
2. Restore into a new isolated Supabase project or isolated database with no
   public application traffic, schedules, webhooks, email, or alerts enabled.
   For Supabase Restore to a New Project, disable external-capable extensions
   such as `pg_cron` and `pg_net` first and reconfigure them only after the
   isolated validation is complete.
3. Provide the rehearsal process only the scoped staging credentials it needs.
   Do not copy production secrets into the restored environment.
4. Run Prisma migration/status validation and the repository database smoke
   suites. Confirm RLS and browser-role revocation before any application access.
5. Compare tenant, storefront connection, order, item, job, file, durable-job,
   compliance-request, and audit counts with the source backup manifest.
6. Import the post-backup deletion/redaction ledger from the authoritative
   private evidence source. Replay `customers/redact`, `shop/redact`, completed
   retention work, and credential revocation in chronological order.
7. Run the privacy worker until no eligible job is queued, leased, retryable, or
   dead-lettered. Verify deleted credentials, identities, media objects,
   production files, and expired exports remain absent.
8. Reconcile Shopify-authoritative state: installation, exact scopes, current
   App Pricing contract, products, paid orders, refunds, and cancellations.
   Webhook replay must use verified, idempotent provider events; never fabricate
   a paid state or bypass the reducers.
9. Verify every retained production file is private, checksum-valid, attached
   to an immutable paid snapshot, and not subject to a deletion action.
10. Run the complete repository check, authenticated staging workers, strict
    submission preflight, tenant-isolation acceptance, and one synthetic
    buyer-to-SVG closeout.
11. Prove the restored environment cannot send traffic to production providers,
    then destroy the rehearsal restore and record its deletion.

## Return-to-service gates

Do not remove maintenance/read-only mode until all are true:

- migration and schema validation pass;
- RLS and two-tenant isolation pass;
- deletion/redaction replay has no unresolved or overdue work;
- no durable, usage, webhook, or subscription dead letters remain;
- Shopify subscription and order reconciliation is current;
- private Storage and checksum validation pass;
- a synthetic paid design reaches private SVG/QC completion;
- external operations alert delivery is observed;
- the incident lead and privacy owner sign the evidence record.

## Failure and rollback

If any validation fails, keep traffic disabled, preserve the failed restore for
forensics, open an incident record using stable non-sensitive codes, and start
again from the last known-good backup. Never repair tenant ownership, payment,
order state, or deletion evidence by editing rows ad hoc. Use migrations,
idempotent reducers, or documented corrective jobs with an audit record.

## Required private evidence

- backup identifier and timestamp;
- restore start/end times and measured RPO/RTO;
- operator/role checklist;
- migration, RLS, isolation, worker, and strict-gate summaries;
- deletion/redaction replay range and terminal counts;
- Shopify reconciliation and webhook-log references;
- private Storage/checksum summary;
- alert receipt reference;
- destroyed-restore confirmation;
- final approval or rollback decision.
