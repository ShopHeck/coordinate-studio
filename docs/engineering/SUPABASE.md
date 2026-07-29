# Supabase environment

## Hosted project

| Field | Value |
| --- | --- |
| Organization | HeckHoldings |
| Project | Coordinate Studio |
| Project reference | `mvuwnhchmxkokaxbrwua` |
| Region | `us-east-2` |
| PostgreSQL | 17 |
| Local link | `supabase link` complete; transient metadata is ignored |

The project URL and publishable browser key are stored in ignored `.env.local`. The database password, database URLs, secret/service-role keys, and session HMAC secret must never be committed or placed in browser-prefixed environment variables.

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

Repositories that are explicitly read-only use a short, bounded retry when the pooler cannot establish a connection. Mutations, transactions, checkout creation, webhook reduction, and other writes are never transport-retried automatically: optimistic versions and provider idempotency determine whether an explicit retry is safe. This prevents a lost response from duplicating a write whose first attempt may have committed.

The Vinext/Cloudflare worker preview builds successfully but raw `node-postgres` traffic to Supabase is not a completed deployment path. Before choosing Cloudflare Workers/Sites for production, put Prisma behind a supported edge connection layer such as Prisma Accelerate or Cloudflare Hyperdrive and rerun all repository/transaction tests. The default `npm run dev` and `npm run build` therefore use the standard Next.js runtime; worker compatibility remains available through the `:worker` scripts.

## Remaining hosted acceptance

1. Open the newest `shopheckllc@gmail.com` magic link while Coordinate Studio is running on port 3012; prove callback, session, dashboard access, and explicit guest-project claiming.
2. Add `SUPABASE_SERVICE_ROLE_KEY` to the hosting provider's server-only secret store for export upload/download. Never use a `NEXT_PUBLIC_` name.
3. Add the production hostname and callback URL to Supabase Auth after hosting is chosen.
4. Run the Sprint 2–5 API journeys against staging, including Stripe webhook replay and a staff production/export round trip.
