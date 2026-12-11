# Coordinate Studio staging operations-alert receiver

This Cloudflare Worker is an independent, environment-bound receipt ledger for
Coordinate Studio operational alerts. The committed configurations are
environment-specific: `wrangler.jsonc` targets staging and
`wrangler.production.jsonc` targets the separately provisioned production D1
database. `wrangler.production.example.jsonc` remains the sanitized template.
Each deployment accepts only the strict aggregate
contract in `lib/domain/operations/operations-alert.ts`. Customer identity,
coordinates, provider payloads, arbitrary text, and tokens cannot pass schema
validation and are never stored or logged by application code.

## Security boundary

- `POST /v1/alerts` requires the Worker secret `INGEST_TOKEN`.
- `ALERT_ENVIRONMENT` is required and rejects valid alerts from the other
  environment with HTTP 409.
- The application sends the same scoped credential through the server-only
  `OPERATIONS_ALERT_WEBHOOK_TOKEN` setting.
- The receiver fails closed with HTTP 503 until its token exists.
- D1 stores only receipt ID, digest, stable code, severity, timestamps, and
  numeric aggregate metrics.
- A daily job deletes receipts older than 90 days.
- The public `GET /health` route reveals no receipt or configuration details.

Never place either token in this repository, command output, a URL, or a
browser. Configure secrets only through the approved account-scoped secret
workflow.

## Deployment sequence

1. Create the staging D1 database and add its non-secret ID to `wrangler.jsonc`.
2. Apply the migration remotely.
3. Deploy the Worker and confirm `/health` returns `status: ok`.
4. Configure a random Worker `INGEST_TOKEN` with at least 32 characters.
5. Configure the Worker URL and matching server-only token in the staging app.
6. Run `npm run accept:staging-alert` through the scoped staging environment.
7. Query D1 for the returned receipt ID, record acknowledgement ownership, and
   rerun `npm run accept:staging-submission`.

## Production provisioning boundary

1. Owner-approve a separate production D1 database, Worker deployment, and
   scoped token creation.
2. Record only the non-secret D1 database ID in `wrangler.production.jsonc`.
3. Apply `migrations-production`, deploy, and set a new production-only
   `INGEST_TOKEN`; never reuse the staging token.
4. Configure the production application URL/token only through the production
   Infisical scope, deploy the reviewed web candidate, and run
   `infisical-agent-run --env production -- npm run accept:production-alert`.
5. Confirm a staging alert returns HTTP 409 at the production receiver and a
   production alert returns HTTP 409 at the staging receiver.
