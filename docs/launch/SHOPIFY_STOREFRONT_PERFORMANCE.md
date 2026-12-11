# Shopify storefront performance acceptance

**Scope:** Coordinate Studio product-page theme app block

**Rule:** Passing source budgets is necessary but does not replace a real browser run on the final review theme.

## Automated budgets

Run:

```sh
npm run build:shopify-theme
npm run accept:shopify-theme-performance
```

The gate fails when:

- JavaScript exceeds 10,000 raw bytes.
- CSS exceeds 12,500 raw bytes (raised from 12,000 for the legible engraving close-up; the 12,000-byte combined gzip budget is unchanged).
- Liquid exceeds 10,000 raw bytes.
- Combined gzip size exceeds 12,000 bytes.
- The block contains inline/remote scripts.
- JavaScript introduces absolute remote URLs, synchronous XHR, `document.write`, or browser storage.
- The stylesheet loses 44px controls or reduced-motion handling.
- The block stops being product-template-scoped.
- The lazily loaded layout engine exceeds 12,000 raw / 5,000 gzip bytes, any outline font exceeds 60,000 gzip bytes, a font loses its OFL notice, or the block references a font asset directly (fonts must load on demand).
- The lazily loaded cart handoff exceeds 3,000 raw bytes, makes anything but its single `cart/add.js` request, or the eager controller calls `cart/add.js` itself.
- Any generated asset contains non-ASCII bytes (storefront CDNs may omit a charset).

Lazy assets: `coordinate-studio-cart.js` (loaded only after approval), `coordinate-studio-areas.js` (loaded only for variants with extra engraving areas), `coordinate-studio-engine.js` (shared layout and SVG renderer) and
`coordinate-studio-font-{serif,sans,condensed}.js` load only after the shopper
selects a place or interacts with the block; a product-page view that never engages
downloads none of them. The controller finds them through the block's
`data-cs-engine` asset URL.

Accepted locally on July 31, 2026: 8,466 bytes JavaScript, 10,715 bytes CSS,
8,500 bytes Liquid, and 8,114 bytes combined gzip.

Accepted locally on December 11, 2026 (shared engine release): 9,161 bytes
JavaScript, 11,991 bytes CSS, 9,780 bytes Liquid, 9,802 bytes combined eager gzip;
lazy engine 3,436 bytes gzip; fonts 50,156 (serif), 23,941 (sans), and 23,872
(condensed) bytes gzip.

Accepted locally on December 11, 2026 (fee and cart release): 9,071 bytes
JavaScript, 11,991 bytes CSS, 9,933 bytes Liquid, 9,862 bytes combined eager gzip;
lazy cart handoff 740 bytes gzip.

Accepted locally on December 11, 2026 (additional engraving areas release): 9,781
bytes JavaScript, 11,991 bytes CSS, 9,974 bytes Liquid, 10,138 bytes combined eager
gzip; lazy areas asset 1,612 bytes gzip (4,000 raw budget).

## Release-candidate browser matrix

Use synthetic data and the exact unlocked review-store product. Preserve the
browser trace, screenshots, and Shopify theme version in the private release
record.

| Surface | Required result |
| --- | --- |
| Product without app block | No Coordinate Studio assets or requests; ordinary product form works |
| Product with app block | One extension script and stylesheet; no duplicate initialization |
| Desktop Chrome/Safari | Designer opens, previews, approves, and adds the real variant to cart |
| Mobile Safari/Chrome | No horizontal overflow; all controls remain at least 44px; cart handoff works |
| Reduced motion | Loaders do not animate continuously |
| App API unavailable | Contained fallback appears; ordinary product form and cart remain usable |
| Personalization paused | New design session is denied with friendly copy; ordinary purchase remains usable |

Record Core Web Vitals for the same product with the block disabled and enabled.
The release owner must review any material LCP, INP, or CLS regression before
submission; a passing asset-size test alone is not performance acceptance.

The staging and review storefronts are password-protected. Do not commit or
place the storefront password in commands, screenshots, or this document. Run
the browser matrix from an already authenticated owner/reviewer session.
