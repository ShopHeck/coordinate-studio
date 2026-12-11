# Route map

Legend: **Public** = anonymous; **Owner** = customer-owned/guest token; **Staff** = active tenant role; **Device** = provisioned kiosk.

| Route | Access | Rendering | Purpose | Sprint |
| --- | --- | --- | --- | --- |
| `/` | Public | Server-rendered | Merchant offer, direct Shopify installation, centralized pricing, and secondary existing-workspace links | Merchant activation release |
| `/products` | Public | Dynamic now; cache policy later | Browse active products | 2 functional |
| `/products/[slug]` | Public | Dynamic availability | Product/variant detail | 2 functional |
| `/design/new` | Public | Dynamic/no-store data | Product and location workflow | 2 functional |
| `/design/[projectId]` | Guest/user owner | Dynamic shell + no-store API data | Template design, save, warning, approve, duplicate, claim, archive | 3 functional |
| `/cart` | Owner | Dynamic/no-store API | Review/reprice items, change quantity, remove, resume/cancel pending checkout | 4 functional |
| `/checkout` | Owner | Dynamic/no-store API | Collect email and create/reuse hosted Stripe Checkout | 4 functional |
| `/order/[orderId]/confirmation` | Owner | Dynamic/no-store API | Poll webhook-verified payment/order status | 4 functional |
| `/auth/sign-in` | Public | Dynamic | Supabase magic-link entry with safe return path | 3 functional when configured |
| `/auth/callback` | Provider callback | Dynamic | Exchange one-time auth code and redirect safely | 3 functional when configured |
| `/api/v1/storefront/shopify/install` | Legacy bookmark | Dynamic/no-store | Redirect to App Home without accepting shop or tenant authority | Retired standalone path |
| `/shopify` | Untrusted shell, then verified Shopify merchant | Raw embedded shell + static client | App Home identity bootstrap, billing, availability control, product import/calibration, publication, and operator-triggered paid-order reconciliation | Shopify submission candidate |
| `/account` | Signed in | Dynamic | Customer overview | 1 shell |
| `/account/designs` | Signed in | Dynamic | Tenant-scoped claimed designs | 3 functional |
| `/account/orders` | Signed in | Dynamic | Tenant-scoped owned order history/status | 4 functional |
| `/dashboard` | Staff | Dynamic | Tenant production metrics and priority jobs | 5 functional |
| `/dashboard/orders` | Staff | Dynamic/paginated | Webhook-verified orders with production context | 5 functional |
| `/dashboard/orders/[orderId]` | Staff | Dynamic | Review immutable snapshots, transition jobs, QC, exports, audit | 5 functional |
| `/dashboard/production` | Operator+ | Dynamic/paginated | Production queue, Shopify paid-line review issues, and state changes | Shopify 10 functional |
| `/dashboard/products` | Staff with `catalog:manage` | Dynamic/no-store | Existing-connection catalog/calibration workspace; installation and reconnection start only in Shopify Admin | Shopify submission candidate |
| `/dashboard/privacy` | Owner/admin with `privacy:manage` | Dynamic/no-store | Hashed privacy request evidence, deadlines, review/legal-hold/completion state | Shopify 11 local |
| `/dashboard/operations` | Owner/admin with `operations:read` | Dynamic/no-store | Redacted webhook, billing, queue, privacy, and production launch signals | Shopify 12 local |
| `/dashboard/templates` | Owner/admin/designer | Dynamic | Versioned template administration | 1 shell, 6 functional |
| `/dashboard/settings` | Owner/admin | Dynamic | Brand, staff, locations, production settings | 1 shell, 6 functional |
| `/kiosk/[locationId]` | Device/Public session | Dynamic/no-store | Touch-first session | 1 shell, 7 functional |
| `/privacy` | Public | Static legal content | Privacy notice and retention summary | Shopify 11 local |
| `/terms` | Public | Static legal content | Service terms | Shopify 11 local |
| `/support` | Public | Static support content | Contact, response targets, and safe support guidance | Shopify 11 local |
| `/data-deletion` | Public | Static legal content | Access/deletion request instructions | Shopify 11 local |
| `/merchant-setup` | Public | Static/cached | Canonical merchant setup tutorial for the App Store listing | Shopify submission candidate |
| `/shopify-setup` | Public | Static/cached | Backward-compatible alias for saved setup links | Shopify submission candidate |
| `/api/v1/privacy/requests/[requestId]/export` | Owner/admin with `privacy:manage` | Dynamic/private download | Verified private compliance export artifact | Shopify 11 development-accepted |
| `/api/v1/shopify/onboarding` | Verified Shopify session + `catalog:manage` | Dynamic/private no-store | Saved product, plan, and production progress for the trusted store; theme placement explicitly unverified | Merchant activation release |
| `/api/internal/workers/privacy` | Vercel cron with server bearer | Dynamic/no-store | Durable export, media purge, and 90/180-day retention batch | Shopify 11 development-accepted |
| `/api/internal/workers/shopify-billing` | Vercel cron with server bearer | Dynamic/no-store | Leased App Events delivery and canonical subscription reconciliation | Shopify 12 local |

## Route boundary rules

- Tenant resolution occurs before data access.
- Account/dashboard/kiosk layouts provide only navigation/presentation; every server use case repeats authorization.
- Dynamic IDs use opaque UUIDs, but unguessable IDs never replace ownership checks.
- Guest confirmation/design access uses separate random tokens in secure cookies or one-time claims, not raw database IDs in query strings.
- Map/canvas modules load only on routes that use them.
- Interactive Mapbox code is dynamically imported only when its public token exists; manual entry is always present.
- The project designer renders the shared outline SVG (`lib/domain/design/render-svg.ts`) as an image with a text alternative; it lazily imports only the selected outline font and holds no authoritative state.
- Supabase sessions are refreshed in `proxy.ts`; each protected read still validates identity and resource ownership server-side.
- Commerce routes never accept tenant or price authority. Pending checkout disables cart mutation, and confirmation reflects only persisted webhook state.
- Dashboard routes validate Supabase identity, active membership, and exact capability before every read or mutation. The browser never supplies tenant or role authority.
- Shopify install and public storefront routes consume HMAC-hashed network
  buckets; authenticated imports, exports, and billing consume server-derived
  tenant buckets; verified webhook deliveries consume validated-shop buckets.
  The PostgreSQL increment is atomic across Vercel instances, and limiter
  failures fail closed.
- Direct design routes consume separate server-derived tenant/user-or-guest
  budgets for creation, reads, mutations, and approval. Direct location lookup
  consumes a shared HMAC-hashed network budget, while private production-file
  delivery consumes a tenant/operator budget after staff authorization.
- Privacy webhook routes verify HMAC before JSON parsing and persist no raw
  body. The owner queue contains hashed references and safe counts only;
  completion/legal-hold mutations require the current version and explicit
  confirmation.
- The internal worker authenticates before database access, derives tenants
  server-side, and uses leased/idempotent PostgreSQL jobs. Privacy exports and
  production files remain private Storage objects; deletions use Storage APIs.
- Legacy standalone install-style routes cannot initiate authentication or
  exchange credentials. They accept no shop or tenant authority and recover to
  App Home; Shopify-owned installation and embedded session bootstrap are the
  only public-app authority path.
- For the public App Store target, `/shopify` replaces the standalone/manual install UI. It serves only an unauthenticated skeleton until App Bridge supplies a verified session token; token exchange and tenant bootstrap occur before merchant data or controls load. Later embedded sections remain client-routed beneath this boundary.
- The theme app extension is versioned under `extensions/` rather than an application page route. It communicates only with public shop/product-bound design-session endpoints and Shopify cart APIs; it never receives merchant Admin API credentials.
- `extensions/coordinate-studio/blocks/coordinate-studio.liquid` is enabled only on product templates. Its Shopify-CDN assets call the same-origin `/apps/coordinate-studio/*` app proxy, then use the locale-aware Shopify Ajax `cart/add.js` endpoint with the real variant ID and one opaque private design property.
- The shopper block fails independently: unavailable/unpublished/expired service state leaves the merchant theme and ordinary product form functional.
- Production downloads are application-authorized private responses, not public Storage URLs.
- Route errors expose stable codes and safe messages; provider/database details stay in redacted logs.
