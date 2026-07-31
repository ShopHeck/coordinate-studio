# Supabase environment

## Hosted projects

| Environment | Organization | Project | Project reference | Region | PostgreSQL |
| --- | --- | --- | --- | --- | --- |
| Development/current production baseline | HeckHoldings | Coordinate Studio | `mvuwnhchmxkokaxbrwua` | `us-east-2` | 17 |
| Staging | HeckHoldings | Coordinate Studio Staging | `cvfigwholxcaspzuyagn` | `us-east-2` | 17 |

The local Supabase link is transient and ignored. Staging values live only in the Infisical `staging` environment and the `coordinate-studio-staging` Vercel project. Project URLs and publishable browser keys may be exposed to the browser; database passwords, database URLs, secret/service-role keys, session HMAC secrets, and cron secrets must never be committed or placed in browser-prefixed environment variables.

The checked-in `supabase/config.toml` is the reviewed staging Auth/SSL contract. It pins the staging Site URL and callback allowlist, keeps confirmed-email and TOTP behavior enabled, and enables database SSL enforcement. Push it only to the explicit staging project reference; production promotion requires a separately reviewed configuration.

## Applied state

- Five reviewed Prisma migration groups are applied and current, including the Sprint 5 production workflow migration.
- The repeatable seed created `coordinate-studio-demo`, one bar pendant variant, one engraving area, six templates, an SVG-only UV laser profile, and an operator-reviewed material preset.
- All 31 application tables have PostgreSQL RLS enabled.
- Database SSL enforcement is enabled; application and migration connections explicitly require TLS.
- `anon` and `authenticated` have no table grants; the application uses trusted server-side Prisma repositories instead of the Data API for business records.
- The public Auth endpoint responds with email sign-up enabled and uses the project's publishable key.
- Database security and performance advisors return no warning-level issues. The Auth advisor reports that leaked-password protection is unavailable on the current plan; the implemented owner flow is passwordless.
- Auth user `shopheckllc@gmail.com` is linked by UUID to one active `BUSINESS_OWNER` membership for `coordinate-studio-demo`; email confirmation remains pending until the newest magic link is opened.
- Local Auth Site URL and redirect allowlist target `http://localhost:3012`, because port 3000 is reserved by another local service.
- Private bucket `production-exports` exists with `public = false`, a 1 MiB limit, and `image/svg+xml` allowlisting.
- No `anon` or `authenticated` Storage policy exposes production exports. The server adapter uses a secret/service-role credential after application authorization.
- A live Storage smoke test uploaded, downloaded, byte-compared, and deleted an immutable SVG with overwrite disabled.

## Connection modes

Standard Next.js development and Vercel-style Node deployment use the Supavisor session endpoint in this repository. It is IPv4-compatible and works with the Prisma PostgreSQL driver adapter. Migrations use the session endpoint on IPv4-only networks; an IPv6-capable environment may use the direct database endpoint.

Hosted Supabase and Supavisor certificates chain to the public Supabase Root 2021 CA, which is not in the default Node trust store. The Prisma adapter removes conflicting URL SSL options and pins that public CA with certificate verification enabled. Do not replace this with `rejectUnauthorized: false` or a persistent `sslmode=no-verify` connection. Direct database smoke scripts may use a local one-command compatibility override only when the local machine's PostgreSQL client cannot load the pinned CA; deployed application traffic remains CA-verified.

Repositories that are explicitly read-only use a short, bounded retry when the pooler cannot establish a connection. Mutations, transactions, checkout creation, webhook reduction, and other writes are never transport-retried automatically: optimistic versions and provider idempotency determine whether an explicit retry is safe. This prevents a lost response from duplicating a write whose first attempt may have committed.

The Vinext/Cloudflare worker preview builds successfully but raw `node-postgres` traffic to Supabase is not a completed deployment path. Before choosing Cloudflare Workers/Sites for production, put Prisma behind a supported edge connection layer such as Prisma Accelerate or Cloudflare Hyperdrive and rerun all repository/transaction tests. The default `npm run dev` and `npm run build` therefore use the standard Next.js runtime; worker compatibility remains available through the `:worker` scripts.

## Staging acceptance — July 31, 2026

- All 16 reviewed Prisma migrations applied to staging and `prisma migrate status` is current.
- The repeatable seed passes through the CA-pinned Prisma adapter.
- Private production-export and privacy-export upload/download/delete smokes pass; mirrored-media Storage API deletion passes.
- RLS and browser-role revocation smokes pass for Shopify identity, calibration, design sessions, privacy workers, and the atomic rate limiter.
- The staging Auth Site URL and callback allowlist target `https://staging-studio.ourcoordinates.com`; email confirmation, 8-character OTPs, TOTP enrollment/verification, and SSL enforcement are enabled.
- Both `coordinate-studio-dev.myshopify.com` and `coordinate-studio-isolation.myshopify.com` provision distinct embedded merchant workspaces through the staging app.
- The authenticated privacy worker returns `200`; the same route without its environment-specific bearer secret returns `401`.

## Remaining hosted acceptance

1. Open the newest `shopheckllc@gmail.com` magic link while Coordinate Studio is running on port 3012; prove callback, session, dashboard access, and explicit guest-project claiming.
2. Run the full customer design/cart/order and staff production/export browser journeys against staging.
3. Rehearse database restore and backup deletion in staging.
4. Promote a separately reviewed Auth URL/SSL contract to the production Supabase project; never reuse staging credentials.
