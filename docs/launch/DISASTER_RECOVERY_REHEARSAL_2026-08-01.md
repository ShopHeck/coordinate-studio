# Isolated recovery and deletion-replay rehearsal — August 1, 2026

**Owner:** Shop Heck LLC  
**Environment:** local, isolated Supabase/PostgreSQL 17  
**Result:** technical rehearsal passed; provider-backup clone still required

This record contains no credentials, customer identity, coordinates, provider
payloads, or private database contents. It documents the codeable recovery
rehearsal completed before Shopify App Store submission.

## Isolation controls

- Docker-backed Supabase was started as a disposable local project with no
  public application traffic.
- No production or staging provider credentials were copied into the restore.
- Shopify signatures used local test-only values.
- Privacy artifact and production-file storage used in-memory test stores.
- The database volume was destroyed with `supabase stop --no-backup` after the
  checks passed.

## Results

| Gate | Result |
| --- | --- |
| Postgres major version | 17 |
| Prisma migrations restored | 17 of 17 |
| Compliance webhook reducer | Pass |
| Duplicate delivery idempotency | Pass |
| Invalid HMAC rejection | Pass |
| Cross-shop rejection | Pass |
| Raw customer payload excluded | Pass |
| Customer redaction replay | Pass |
| Shop credential and identity redaction | Pass |
| Durable privacy export and checksum | Pass |
| Storefront media purge | Pass |
| 180-day production retention | Pass |
| 90-day guest-draft retention | Pass |
| Privacy evidence aggregation/purge | Pass |
| Concurrent lease single-claim behavior | Pass |
| Worker tables protected by RLS | Pass |
| Browser-role table privileges revoked | Pass |
| Private artifact bucket contract | Pass |
| Temporary fixtures removed | Pass |
| Isolated restore destroyed | Pass |

## Drift corrected during rehearsal

The current Supabase CLI rejects the retired `[local_smtp]` configuration
section. The repository now uses the supported `[inbucket]` section, allowing
the Postgres 17 recovery environment to initialize successfully.

## Remaining provider evidence

This technical rehearsal does **not** replace a Supabase provider-backup clone.
Before submission, an owner must use Supabase **Restore to a New Project** from
the staging backup page, review the displayed incremental cost, and then run
the full `DISASTER_RECOVERY_RUNBOOK.md` against that isolated clone.

Rechecked August 11: the linked staging project currently has no physical
backups and PITR is disabled. Supabase requires a paid source with physical
backups for this beta and creates a separate billable project, so the provider
drill is awaiting explicit cost approval rather than a missing code path.

The provider clone is database-only: Storage objects/settings, Edge Functions,
Auth settings/API keys, Realtime settings, and some project configuration must
be revalidated separately. External-capable extensions such as `pg_net` and
`pg_cron` must be disabled before testing. Destroy the clone and retain its
backup identifier, timestamps, deletion-replay range, count comparison, and
deletion confirmation in the private release record.

Official reference: <https://supabase.com/docs/guides/platform/clone-project>
