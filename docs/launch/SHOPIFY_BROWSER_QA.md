# Shopify submission browser QA

**Environment:** `https://staging-studio.ourcoordinates.com`

**Evidence date:** July 31, 2026

**Data rule:** Synthetic fixtures only

## Accepted checks

| Surface | Viewport | Result | Evidence |
| --- | --- | --- | --- |
| Direct customer designer `/design/new` | Desktop Chromium | Pass | Product, location search, exact coordinates, deterministic format preview, Mapbox map, and save action render; zero console errors or warnings |
| Direct customer designer `/design/new` | 390 × 844 Chromium | Pass | Core controls remain available, document width equals viewport width, and no console errors or warnings occur |
| Direct App Home `/shopify` outside Shopify | Desktop Chromium | Pass | App Bridge is not loaded, no merchant authority is inferred, and the user receives an honest **Open Shopify Admin** recovery action with zero console errors or warnings |

Artifacts are stored under the ignored `output/playwright/shopify-submission-rate-limits/`
directory. They contain rendered structure only and are not submission screenshots.

## Release-candidate matrix still required

Use a Shopify-owned launch and synthetic catalog/order data. Store private
screenshots, recordings, and account links outside source control.

| Surface | Desktop Chrome | Mobile Chrome | Safari | Firefox | Keyboard | Screen reader |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Embedded install and App Home | Pending | Pending | Pending | Pending | Pending | Pending |
| Plan selection and return | Pending | Pending | Pending | Pending | Pending | Pending |
| Product import and calibration | Pending | Pending | Pending | Pending | Pending | Pending |
| Pause/resume storefront control | Pending | Pending | Pending | Pending | Pending | Pending |
| Enabled Shopify product block | Pending | Pending | Pending | Pending | Pending | Pending |
| Disabled/unavailable product fallback | Pending | Pending | Pending | Pending | Pending | Pending |
| Shopper design through Shopify cart | Pending | Pending | Pending | Pending | Pending | Pending |
| Operator job, SVG, and QC | Pending | Pending | Pending | Pending | Pending | Pending |

## Acceptance rules

- Core actions remain available on mobile; unavailable functions explicitly say so.
- No horizontal document scrolling at 320, 375, 390, or 430 CSS pixels.
- Customer and kiosk controls retain at least 44 × 44 CSS pixel touch targets.
- Keyboard focus is visible and follows the visual workflow.
- Status, validation, loading, pause, and failure states are announced without relying on color alone.
- The storefront block changes no unrelated product-page or cart behavior when disabled, paused, expired, or unavailable.
- No 3xx loop, 4xx/5xx page, uncaught exception, console error, or failed core request appears during the reviewer path.

Shopify requires core app/theme functionality to remain available on mobile and
recommends vertical flow without horizontal scrolling. This matrix is release
evidence, not a replacement for Shopify's own automated and human review.
