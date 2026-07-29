# Shopify Sprint 7 delivery record

## Outcome

The public-app install and tenancy foundation is implemented and development-accepted without removing or changing the existing standalone catalog connector. Two live development stores passed embedded bootstrap and tenant isolation, and the corrected uninstall/reinstall lifecycle cleared revoked credentials before safely exchanging a fresh token. The public target now has a real embedded route and server authentication boundary instead of a documentation-only plan.

## Delivered

- `/shopify` renders an untrusted App Home shell with no protected merchant data in its initial HTML.
- The route emits isolated raw HTML so the current Shopify CDN App Bridge is the first script, without `async`, `defer`, or module semantics, and receives the server-configured client ID through the required meta tag.
- `POST /api/v1/shopify/session/bootstrap` accepts no tenant/shop/user authority from JSON or query parameters.
- Session JWT verification enforces HS256, exact app audience, matching HTTPS issuer/destination shop, permanent `myshopify.com` syntax, activation time, expiry, and a bounded lifetime.
- First access performs online identity exchange plus expiring offline access-token exchange. The associated Shopify user must match the verified JWT subject.
- The server reads shop ID/name/currency through GraphQL before provisioning.
- `StorefrontMerchantIdentity` maps the verified shop/user to a local user, tenant, and active owner/admin membership. User email is optional and is not identity authority.
- An existing standalone connection for the same permanent shop is adopted rather than duplicated, preserving imported products and historical snapshots.
- Offline/refresh tokens remain encrypted with tenant/shop credential context and never enter API responses or logs.
- Verified uninstall handling marks the connection disconnected and clears stored access/refresh ciphertext and granted scopes; reinstall can retain eligible tenant configuration but must exchange a fresh token.
- The reusable embedded actor resolver repeats session, membership, capability, tenant-state, and cross-shop checks for later APIs.
- `/shopify` receives explicit frame-ancestor, no-store, referrer, and content-type response protections.
- `shopify.app.production.toml.example` describes the embedded managed-installation target while the old example stays explicitly development-only.

## Regression protection

- No existing standalone OAuth, Supabase staff, catalog import, cart, Stripe, order, production, webhook, or export route was removed.
- Prisma validation and strict TypeScript pass.
- ESLint passes.
- Unit coverage increased from 47 to 52 tests, including valid signature, wrong signature, wrong audience/shop, expiry/lifetime, and strict Bearer-header cases.
- The rendered application smoke suite checks the embedded shell, its frame policy, the absence of untrusted query data in HTML, and fail-closed bootstrap behavior without configuration.
- `test:shopify-sprint7-isolation` signs short-lived test session tokens with the configured server secret, resolves both live merchants through the production actor boundary, and proves own-tenant reads succeed while cross-tenant reads fail.
- The complete worker-compatible build and all prior route smoke tests pass.
- The hosted development migration is applied, and a read-only smoke query confirms the table, RLS, revoked browser-role privileges, and nullable user email.

## Live development-store evidence

On 2026-07-28, the embedded app was installed in the `coordinate-studio-dev.myshopify.com` development store using the released `read_products`-only configuration.

- Shopify Admin loaded `/shopify` as an embedded App Home with no manual shop-domain field or Coordinate Studio sign-in.
- App Bridge produced a session token, the bootstrap endpoint verified it, and the UI reached **Coordinate Studio Dev is securely connected** without browser-console errors.
- The database contains one verified merchant identity and one active encrypted storefront connection for the shop. Both resolve to the same tenant, the membership is active with `BUSINESS_OWNER`, and the stored scope set is exactly `read_products`.
- A second App Home reload resolved the same workspace successfully, providing the first idempotent reuse check.
- The Supabase project was restored from an automatic free-tier pause before acceptance. The hosted RLS/privilege smoke test passed again after restoration.
- The first uninstall exposed a configuration gap: the dashboard-created `coordinate-studio-2` version had no webhook subscriptions, so Shopify could not deliver `app/uninstalled`. The repository was linked to Shopify CLI and `coordinate-studio-3` was released with exactly `products/update`, `products/delete`, and `app/uninstalled`; the Dev Dashboard now reports all three active subscriptions.
- Shopify then delivered the corrected `app/uninstalled` webhook. The stored connection became disconnected, access/refresh ciphertext and scopes were cleared, the disconnect timestamp was recorded, and the deduplicated webhook event completed without a safe error.
- Reinstall recovered the same verified workspace and tenant but exchanged a fresh credential, restored only `read_products`, and cleared the disconnect timestamp.
- A second live development store, `coordinate-studio-isolation.myshopify.com`, installed independently and reached **Coordinate Studio Isolation is securely connected** without browser-console errors.
- Each store has one active identity and connection on a distinct server-derived tenant. Both production actor resolutions match their stored tenant, own connection reads succeed, and attempts to read the other store's connection are denied.
- The two-store proof used the same Shopify account owner across both development stores. Distinct verified shop/user actors and repository-level cross-tenant denial prove the application isolation boundary; repeating with a second real Shopify staff user remains desirable production hardening.

## Sprint acceptance and remaining launch gates

Shopify Sprint 7 is **complete and live-accepted in development**. This does not make Coordinate Studio App Store-ready. Before production submission:

1. Replace the temporary development tunnel with a stable HTTPS staging origin and redeploy the managed Shopify configuration.
2. Repeat install from a clean/incognito browser with third-party cookies blocked.
3. Preferably repeat the role/identity path with a second real Shopify staff user.
4. Disable the standalone profile only in the stable production configuration.

Product development can now proceed to Shopify Sprint 8: imported-product geometry, exact preview calibration, versioned approval, and explicit publication.
