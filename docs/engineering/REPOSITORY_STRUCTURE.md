# Repository structure

```text
coordinate-studio/
├── app/                         # App Router pages and transport boundaries
│   ├── api/
│   │   ├── health/              # Liveness and integration readiness
│   │   ├── v1/                  # Versioned public/application HTTP contracts
│   │   └── webhooks/stripe/     # Raw verified payment events
│   ├── account/                 # Customer-owned designs and orders
│   ├── auth/                    # Supabase sign-in/callback/sign-out boundaries
│   ├── dashboard/               # Tenant staff operations
│   ├── design/                  # New/resume designer routes
│   ├── kiosk/                   # Device-scoped touch experience
│   ├── products/                # Tenant catalog storefront
│   ├── cart/ checkout/ order/   # Commerce experience
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── ui/                      # shadcn-compatible primitives
│   ├── layout/                  # public/account/dashboard/kiosk shells
│   ├── marketing/               # catalog and merchandising composition
│   ├── designer/                # guided workflow and canvas composition
│   ├── commerce/                # cart, checkout, confirmation compositions
│   └── dashboard/               # queue/table/job composition
├── lib/
│   ├── config/                  # environment and runtime configuration
│   ├── application/             # checkout, production export, staff page use cases
│   ├── db/                      # Prisma client and repositories
│   ├── domain/
│   │   ├── coordinates/         # formatting and location value rules
│   │   ├── design/              # schema, templates, geometry, approval
│   │   ├── commerce/            # cart input/totals and payment reducer
│   │   └── production/          # state machine and safe export construction
│   ├── integrations/
│   │   ├── maps/                # Mapbox adapter
│   │   ├── payments/            # Stripe adapter
│   │   ├── storage/             # private production-file adapter
│   │   └── supabase/            # Auth/browser/server clients
│   └── security/                # tenant context and role capabilities
├── prisma/
│   ├── schema.prisma            # PostgreSQL source schema
│   ├── migrations/              # reviewed SQL migrations by sprint
│   └── seed.ts                  # repeatable demo foundation
├── docs/
│   ├── product/                 # PRD and sprint outcomes
│   ├── engineering/             # architecture and contracts
│   └── adr/                     # durable architecture decisions
├── tests/                       # unit, render, API, hosted DB, and Storage acceptance
├── public/                      # public static assets only
├── .env.example                 # key contract; no real secrets
├── components.json              # shadcn/ui aliases
├── prisma.config.ts
├── proxy.ts                     # Supabase session refresh; not authorization
└── AGENTS.md                    # implementation invariants
```

## Growth rules

- Add a route only when it represents a user journey or stable integration contract.
- Add business behavior to a domain/application module before wiring UI.
- Add provider-specific objects only inside the matching integration adapter.
- Add repository interfaces by aggregate (`DesignProjectRepository`), not generic CRUD abstractions.
- Put reusable primitives in `components/ui`; keep product-specific compositions near the feature.
- Split into `packages/` only when a second deployable application genuinely needs the same compiled module. The kiosk is initially a route/configuration, not a separate app.
- Do not add an `apps/admin` deployment merely to organize dashboard code; route groups and authorization are sufficient now.
