# Coordinate Studio contributor guide

## Product invariant

Coordinate Studio converts sensitive location data into customer-approved, immutable production snapshots. Never let AI or client-side state directly control money, tenant access, order state, inventory, or production output.

## Architecture rules

- Keep the application a modular monolith until measured constraints justify extraction.
- Keep domain logic in `lib/domain`, provider code in `lib/integrations`, and authorization in server-side security modules.
- Every tenant-owned query must include a trusted server-derived `tenantId`.
- Never accept `tenantId`, price, role, order status, or production status as authoritative client values.
- Store money as integer minor units and physical measurements as decimal millimeters.
- Preserve an immutable design snapshot on each order item.
- Use explicit state transitions and optimistic version checks for production jobs.
- Validate at every boundary with Zod; database constraints remain the final backstop.
- Generated SVG must be allowlist-built or sanitized and must never contain scripts, remote references, filters, event handlers, or user-authored markup.

## Delivery rules

- Update the relevant contract document when routes, entities, permissions, or provider boundaries change.
- Add tests with domain behavior, authorization rules, webhook reducers, and production exports.
- Do not present a provider adapter or placeholder route as a completed integration.
- Use accessible labels, visible focus, reduced-motion support, and touch targets at least 44px for customer/kiosk controls.
