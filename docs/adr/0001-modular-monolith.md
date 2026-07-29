# ADR 0001: Start as a modular monolith

**Status:** Accepted  
**Date:** 2026-07-16

## Context

Coordinate Studio spans storefront, designer, commerce, operator dashboard, production exports, and kiosk mode. Several workflows share strong transactional invariants, especially payment-to-order-to-production and approved-design-to-export.

## Decision

Build one Next.js TypeScript application with explicit domain modules, provider adapters, a shared Prisma schema, and PostgreSQL transactions. Keep background execution behind an interface so expensive jobs can move to a separate worker without changing domain contracts.

## Consequences

Positive:

- Faster vertical-slice delivery and simpler local development
- Stronger transaction boundaries for checkout and production creation
- One authorization and tenant-isolation model
- Easier end-to-end testing and operational visibility

Tradeoffs:

- Module discipline must be enforced through structure and review rather than network boundaries
- Long-running or CPU-heavy export work cannot remain in request handlers at scale
- Independent scaling/deploys are deferred

## Extraction triggers

Extract a service or worker only when at least one is measured: request-runtime limits block reliable work, queue workloads need independent scaling, provider isolation materially improves reliability, or team ownership/deploy contention becomes a sustained bottleneck.
