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
- CSS exceeds 12,000 raw bytes.
- Liquid exceeds 10,000 raw bytes.
- Combined gzip size exceeds 12,000 bytes.
- The block contains inline/remote scripts.
- JavaScript introduces absolute remote URLs, synchronous XHR, `document.write`, or browser storage.
- The stylesheet loses 44px controls or reduced-motion handling.
- The block stops being product-template-scoped.

Accepted locally on July 31, 2026: 8,466 bytes JavaScript, 10,715 bytes CSS,
8,500 bytes Liquid, and 8,114 bytes combined gzip.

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
