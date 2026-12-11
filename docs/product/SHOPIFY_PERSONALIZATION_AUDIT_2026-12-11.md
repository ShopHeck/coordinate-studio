# Coordinate Studio audit: optimization and usefulness for personalized-product stores

Date: December 11, 2026. Scope: the Shopify path a merchant and shopper actually touch — theme app extension, app-proxy storefront API, layout engine, cart handoff, paid-order ingest, production export, and the merchant surfaces. Security, tenancy, privacy, and billing plumbing are mature and were not re-audited beyond what affects these flows.

Bottom line: the platform's trust boundaries are strong. The product itself is narrow. The layout engine only produces good results on a small band of engraving sizes, the preview the shopper approves is not rendered with the same font as the production file, merchants cannot charge for personalization, and nothing flows back into Shopify Admin. Those four items limit who can use the app and how much they would pay for it more than anything else.

## Status

- December 11, 2026: items 1, 2, 4, and 16 implemented (size-relative layout, shared outline fonts and renderer with vector-path production export, keyboard map and 44 px controls, one engine shared by server and storefront). See `docs/engineering/ARCHITECTURE.md` → "Layout and typography contract".
- December 11, 2026: items 3, 5, and 6 implemented without new scopes (checkout validation function for required personalization and fee coverage, Shopify-priced fee product as a nested cart line, quantity-aware add-to-cart with cart-drawer refresh, fee-shortfall review issues). Editing a design from the cart is deferred. See `docs/engineering/SHOPIFY.md` → "Required personalization, fee, and cart handoff".
- December 11, 2026: items 7 and the no-scope-change half of 10 implemented (proof on the Thank you and Order status pages; Admin order-details block with proof, production status, and review issues). The confirmation-email snippet and the write-back half of 10 (`write_orders`) are deferred. See `docs/engineering/SHOPIFY.md` → "Order proofs for customers and staff".
- December 11, 2026: item 8 implemented as a constraints editor (templates as validated, versioned definitions; per-field labels, limits, required, uppercase; offered and default fonts; per-template minimum text height; create from a base layout; archive with a last-template guard). Free-form layout editing is deferred. See `docs/engineering/SHOPIFY.md` → "Merchant-editable design templates".
- December 11, 2026: item 9 implemented (up to three extra text-only engraving areas per variant, each with its own template, size, required switch, storefront fields and preview; one multi-area production SVG). The hosted designer stays main-area only and extra areas carry no separate fee. See `docs/engineering/SHOPIFY.md` → "Additional engraving areas".

## P0: correctness and trust

### 1. Layout uses absolute millimetres, so it fits only ~24–40 mm × 4–6 mm areas

`lib/domain/design/studio.ts` hard-codes font sizes (`1.2 mm`, `0.92 mm`, …), vertical offsets (`±1.5 mm`) and icon positions (`centerX - 11.8 mm`) regardless of the engraving area.

- On a 20 mm pendant, the compass/heart icon sits ~3 mm outside the safe area, so those templates always fail `fitsSafeArea`.
- On an 80 × 50 mm cutting board, wallet, or tumbler wrap, the result is a single ~1.3 mm-tall strip in the middle of the product. The design passes the fit check, but the result is unusable.
- In practice, only bar necklaces and bracelets render well. That excludes most of the engraved-gift catalogue: cutting boards, wallets, keychains, tumblers, ornaments, and plaques.

**Fix:** make every slot relative to the safe rectangle: font size as a fraction of safe height, divided across the template's line count; icon offsets relative to the measured text block; then an auto-fit step that scales down to the safe width, with a merchant-set minimum legible size in mm. Keep the output in decimal millimetres. Add property tests across area sizes from 10×3 mm to 300×200 mm.

### 2. The approved preview is not what gets engraved

There are three different font stacks for the same choice:

| Choice | Storefront preview (`scripts/shopify-theme/coordinate-studio.js`) | Studio (`studio.ts`) | Production SVG (`lib/domain/production/svg.ts`) |
| --- | --- | --- | --- |
| serif | Cormorant Garamond, Georgia | Cormorant Garamond, Georgia | Georgia |
| condensed | DIN Condensed, Arial Narrow | Arial Narrow, DM Sans | Arial Narrow, Arial |

- The storefront preview depends on fonts installed on the shopper's device, and none are loaded.
- The SVG emits live `<text>`, so LightBurn, EZCAD, or Glowforge substitute whatever font the operator's machine has.
- The fit check estimates width as `chars × size × coefficient`, so `WWWW` and `iiii` "fit" identically.

This undermines the product invariant ("customer-approved, immutable production snapshots").

**Fix:** bundle the OFL fonts (Cormorant Garamond and DM Sans are both OFL) and add a licensed condensed face. Measure width server-side with real glyph metrics (fontkit/opentype.js). Export text as outlined paths, and keep a separate editable-text variant only as an operator option. Serve a WOFF2 subset from the extension, lazy-loaded after the first interaction, so the shopper sees the same glyphs. Record the font file checksum in the snapshot.

### 3. Shoppers can buy "personalized-only" products without a design

The fallback text tells shoppers to use the theme's native Add to cart. That is fine for optional engraving. For engraving-required products, it creates paid orders with no design, and those land in the manual review queue.

**Fix:** add a per-product merchant setting, **Personalization required**. Enforce it with a Shopify **Cart and Checkout Validation Function** that rejects lines for flagged variants that lack a valid `_coordinate_studio_design`. Do not rely only on hiding the theme button: client state must not control order validity.

### 4. Accessibility rule violations (AGENTS.md)

- The finish toggle is `min-height: 34px`, below the 44 px minimum (`extensions/coordinate-studio/assets/coordinate-studio.css:28`).
- The map is `role="application"` but has no keyboard handling, so the pin cannot be moved without a pointer. Add arrow keys (nudge the pin), +/- (zoom), and an announced coordinate readout.

## P1: make it worth paying for (merchant revenue)

### 5. Merchants cannot charge for personalization

The cart handoff adds the same variant at the same price. Most engraving stores charge a $5–$25 engraving fee, and without one the app adds cost but not margin.

**Options, in order of simplicity:**

- (a) Add a merchant-designated "Engraving" fee variant to the same `cart/add.js` call, linked by a shared hidden property.
- (b) Use a Cart Transform Function to attach the fee as a bundle component. Verify plan availability for price adjustments before committing to this.

Either way, the fee amount comes from server-side merchant configuration, never from the storefront payload. Option (a) may need `write_products`, which is a scope increase that every merchant must re-approve.

### 6. Cart UX breaks common themes and limits order value

- The quantity is hard-coded to `1`, and the theme's quantity selector is ignored.
- After adding, the block always runs `location.assign('/cart')`. That bypasses cart drawers and kills cart upsells, and themes such as Dawn do not refresh.
- There is no "edit design" path from the cart. Changing a typo means removing the line and starting over.

**Fix:** read the product form's quantity input. Offer a block setting: open cart drawer (dispatch `cart:refresh` or use the theme's section rendering) or go to `/cart`. Add an `Edit design` link that reopens the approved session.

### 7. No proof after purchase

The cart, order confirmation, and order status page show only text properties. Customers who want to confirm what they ordered open support tickets, and support time is one of the plan's tracked costs.

**Fix:** add a Checkout UI extension on the Thank-you and Order status pages that renders the approved proof image from the immutable snapshot, plus a documented Liquid snippet for the order-confirmation email. Serve the proof by opaque design reference with a short-lived signed URL, without exposing coordinates beyond what is already in line properties.

### 8. Templates are hard-coded, and the merchant has no control

- There are six slugs in a TypeScript enum. `/dashboard/templates` is a placeholder page.
- Merchants cannot enable or disable templates per product, or set character limits (fixed at 40/30/60), uppercase-only, default font, allowed coordinate formats, or field labels.
- The storefront script identifies templates by character position (`slug[2] === "m"` for compass, `slug[0] === "h"` for heart, `fmt.length === 15` for decimal degrees), so any new template silently renders as the wrong layout.

**Fix:** make template definitions data (slots + relative geometry + constraints), validated with Zod and versioned. The server and storefront both consume the same compiled definition (see item 16). Ship the merchant editor for the constraints first, and leave free-form layout editing for later.

### 9. One engraving area per variant

`loadReadyVariant` takes `engravingAreas … take: 1`. That rules out front/back pendants, ring inside/outside, and two-sided tags, which are standard jewelry options. Extend the snapshot to an ordered list of areas, each with its own document and SVG page.

## P1: operations — meet operators inside Shopify

### 10. Nothing is written back to Shopify

With only `read_orders`, production status lives in a separate dashboard, and merchants triage orders in Shopify Admin.

- **No scope change:** add an Admin UI extension (order details block) that shows the proof, production status, and a signed SVG download, backed by the existing tenant-scoped production APIs.
- **With a scope change** (re-consent required; record it in `docs/engineering/SHOPIFY.md`): add order tags or metafields on job transitions (`write_orders`). Optionally hold fulfillment until QC passes (`write_merchant_managed_fulfillment_orders`). Hold, not auto-fulfil: production status must not drive order state without an explicit operator action.

### 11. Export formats are too narrow for real shops

There is SVG with live text only. Add:

- outlined SVG
- PDF
- DXF (EZCAD/fibre lasers)
- PNG at a configurable DPI (UV printers)
- a **jig/gang sheet**: N approved items laid out on a merchant-defined fixture grid in one file

The jig sheet is the biggest operator time saver for batch jewelry engraving. The existing batch ZIP (`app/api/v1/production/exports/batch/route.ts`) is the natural place to add it.

## P2: performance and unit cost

### 12. Every product-page view writes a session row

`start()` runs on load and again on every variant change. `startStorefrontDesignSession` makes ~5 reads plus 1 insert per call, through the app proxy, and counts against the session rate limit. Bots and casual browsers generate most of these writes, but most product-page views never personalize.

**Fix:** split the work in two:

1. A cacheable, read-only variant configuration endpoint (keyed by shop + variant + render-profile version, with short `s-maxage`).
2. Session creation deferred to the first real interaction (search, pin, or field focus). Use an `IntersectionObserver` to prefetch the configuration only.

This cuts DB writes by roughly the view-to-engagement ratio and speeds up first paint of the block.

### 13. Map cost scales with shopper fiddling

Each drag or zoom fetches a new Mapbox Static Images render through the server, with `cache-control: private`. Every pin nudge is a billable request and server egress, and your plan prices are fixed.

**Fix:** use z/x/y raster tiles composed client-side and served with a public CDN cache. Alternatively, snap the static-image center to the tile grid and cache publicly, and position the pin client-side. Then drags reuse cached images.

### 14. Body-wide subtree MutationObserver

`obs(D.body, watch, { childList: true, subtree: true })` runs on every DOM mutation of the product page, including image galleries, reviews widgets, and recommendations. Observe only the product form, and listen for the common theme variant events (Dawn's `variant:change` pub/sub, `change` on `[name="id"]`).

### 15. Losing work on expiry or navigation

A 2-hour session expiry shows "Session expired. Reload." and discards the design. Back/forward navigation also loses it.

**Fix:** persist the draft (place, fields, template) in `sessionStorage` keyed by product, and on `STOREFRONT_SESSION_EXPIRED` transparently start a new session and restore the draft before retrying the call.

### 16. Duplicated, hand-golfed layout code

`scripts/shopify-theme/coordinate-studio.js` re-implements the layout engine and coordinate formatter in code-golfed form (`fmt[8] === "d"`, `slug[2] === "m"`) even though `terser` already minifies the build. It works today, but every layout change must be made twice and kept in sync by hand.

**Fix:** bundle `lib/domain/design/studio.ts` and `lib/domain/coordinates/format.ts` into the extension asset with esbuild + terser, and keep `npm run accept:shopify-theme-performance` as the budget gate. The server still recomputes and validates the document at approval, so the client copy remains a preview only.

## P2: reach and fit

### 17. English only

All shopper strings are hard-coded English in JS. Only the heading, eyebrow, and description are block settings. Add extension locale files and pass translated strings through `data-` attributes or a JSON script tag. Let the date field follow a merchant-chosen format.

### 18. Brand fit

The proof stage colors are hard-coded (`#242b28`, `#18201c`), and the block exposes no color, radius, or typography settings. Add a `color_scheme` setting and CSS custom properties that inherit theme fonts and colors. Engraving stores are brand-sensitive, and a mismatched widget is a common reason to uninstall.

### 19. Personalization breadth (after activation data supports it)

The location pipeline (search, pin, snapshot, safe SVG) is reusable for:

- **Street map line art** of the selected place: Mapbox vector data → simplified SVG paths. This is laser-native and a high-value SKU.
- **Star map** for a date and place: computed locally, with no provider cost or extra privacy surface.
- **Names / monogram only**: the simplest way to serve non-coordinate engraving stores with the same production workflow.

Each extends the addressable merchant base without new infrastructure. Gate them on the first-five-merchant results, as the launch plan already requires.

### 20. Billing still in `observe`

The launch plan already makes enforcement priority 1. Until it ships, product caps and export allowances are advisory, so items 5 and 11 should not be priced as plan differentiators until enforcement is live.

## Suggested order

| Step | Items | Why first |
| --- | --- | --- |
| 1 | 1, 2, 4, 16 | Preview/production fidelity and size coverage are prerequisites for any merchant beyond bar jewelry. 16 removes the duplicate engine before it is changed. |
| 2 | 3, 5, 6 | Required personalization, engraving fees, and a working cart make the app earn money for the merchant. |
| 3 | 12, 13, 15 | Cuts per-view DB and Mapbox cost before traffic grows. |
| 4 | 10, 7, 11 | Operator and customer surfaces inside Shopify; reduces support time. |
| 5 | 8, 9, 17, 18, 19 | Breadth, once the first cohort shows which requests recur. |

Contract documents to update when these land: `docs/engineering/API_BOUNDARIES.md` (variant-config endpoint, proof endpoint), `docs/engineering/SHOPIFY.md` (any scope increase, Functions, Admin/Checkout UI extensions), `docs/engineering/DATABASE.md` (multi-area snapshots, template definitions, fee configuration).

## Not verified in this audit

- Tests were not run. `node_modules` is absent in this checkout.
- No live storefront, Mapbox billing data, or production traffic was inspected. The cost figures in items 12–13 are structural, not measured.
- Shopify plan availability for Cart Transform price adjustments (item 5b) must be confirmed against current Shopify documentation before design work.
