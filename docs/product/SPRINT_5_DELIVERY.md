# Sprint 5 delivery record

## Outcome

Sprint 5 connects verified payment to a controlled operator workflow. Each paid order item is promoted exactly once into a tenant-owned production job. Staff can review the immutable customer-approved snapshot, move the job through explicit versioned transitions, generate an allowlist-built SVG, store it in private Supabase Storage, complete quality control, and finish the order with an audit trail.

The workflow does not directly control an engraving machine. SVG files remain operator-reviewed exports.

## Delivered workflow

1. A successful, verified Stripe event calls the idempotent paid-order promotion use case.
2. The server derives setup and engraving duration from the tenant product record.
3. Active tenant staff are authorized from a server-validated Supabase identity and database membership.
4. Operators review the paid order item and its immutable approved snapshot.
5. Every state mutation supplies the current job version and follows the domain transition map.
6. Export generation loads the stored snapshot, validates it, and constructs SVG from an element allowlist.
7. The server hashes the exact bytes, reserves an idempotent file version, and uploads to a private tenant/job path with overwrite disabled.
8. Downloads repeat tenant/capability checks, verify size and SHA-256, and add an audit record.
9. Quality control requires spelling, placement, and finish checks for a pass, or a reason for failure.
10. Completing all production jobs advances the paid order to `COMPLETED` without accepting browser status authority.

## Production states

`QUEUED`, `NEEDS_REVIEW`, `READY`, `ENGRAVING`, `QUALITY_CONTROL`, `PASSED`, `FAILED`, `COMPLETED`, and `CANCELLED` are explicit database states. The pure transition map rejects invalid moves, terminal-state mutations, missing failure/review notes, and stale versions. A quality-control pass cannot be submitted unless all required checks are true.

## Staff permissions

| Role | Read dashboard/orders | Read production | Move jobs | Generate/download exports |
| --- | --- | --- | --- | --- |
| Business owner | Yes | Yes | Yes | Yes |
| Administrator | Yes | Yes | Yes | Yes |
| Designer | Yes | Yes | No | No |
| Production operator | Yes | Yes | Yes | Yes |
| Customer | No | No | No | No |
| Kiosk device | No | No | No | No |

Hidden interface controls are only presentation. Each page, route handler, and repository call repeats identity, active membership, capability, and tenant checks on the server.

## HTTP routes

- `GET /api/v1/production/jobs`
- `GET /api/v1/production/jobs/:jobId`
- `PATCH /api/v1/production/jobs/:jobId/status`
- `POST /api/v1/production/jobs/:jobId/qc`
- `GET /api/v1/production/orders/:orderId`
- `POST /api/v1/production/exports`
- `GET /api/v1/production/files/:fileId/download`

The browser may submit an opaque record ID, requested target transition, expected version, QC answers, operator notes, machine choice, and export idempotency key. It may not supply authoritative tenant, role, order state, price, snapshot, SVG, storage path, checksum, or production status.

## Database and Storage

Migration `20260717223234_sprint5_production_workflow` adds job versions/timestamps, production file lifecycle state and idempotency, and constraints for version, duration, checksum, private storage paths, and lifecycle timestamps. It also creates the private `production-exports` bucket when Supabase Storage is available.

Production bytes are stored under server-built tenant/job paths. The bucket is private, limited to `image/svg+xml`, capped at 1 MiB, and has no `anon` or `authenticated` object policy. Only the server Storage adapter uses the service credential. Uploads use `upsert: false`; a repeated idempotency key returns the existing file rather than overwriting it.

## Acceptance evidence

- Hosted Prisma migration deployment and repeatable seed passed.
- Supabase security and performance advisors returned no issues.
- The real hosted-database flow proved idempotent job creation, tenant isolation, invalid/stale transition rejection, assignment/timing, QC validation, completion, checksum/version persistence, re-export idempotency, and auditing.
- The real private-Storage smoke test uploaded, downloaded, byte-compared, and deleted an SVG using the server adapter.
- Unit coverage exercises the state machine, permission matrix, immutable snapshot parser, SVG attack corpus, and checksums.
- The unauthenticated production API fails closed with `401 STAFF_AUTH_REQUIRED`.
- Desktop and mobile protected-workspace browser checks produced no console errors.

## Environment activation

The first email-backed Supabase Auth identity, `shopheckllc@gmail.com`, now has an active `BUSINESS_OWNER` membership for `coordinate-studio-demo`. The latest magic link targets the live local callback on port 3012 and still must be opened by the owner to confirm the email and create the browser session. Set `SUPABASE_SERVICE_ROLE_KEY` only in ignored local/server secrets to enable export persistence and downloads. Do not put it in a `NEXT_PUBLIC_` variable or send it through chat.

## Known limits and Sprint 6 entry point

- Export execution is synchronous; a durable background queue remains a hardening milestone.
- SVG text is preserved as editable text; licensed-font path conversion is not claimed.
- There is no direct engraving-machine control.
- Tax, shipping labels, notification email, refunds, staff invitation UX, and tenant administration remain future work.

Sprint 6 adds tenant product/template/location/staff administration, invitations, branding, SaaS subscription state, and feature entitlements without weakening the production boundaries delivered here.
