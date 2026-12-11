# Shopify App Store media brief

This brief converts the shipped Coordinate Studio workflow into factual,
conversion-focused listing media. Capture every frame from the final release
candidate using synthetic product, order, location, and customer data.

## Accepted release-candidate source

The staging-only `Personalized Cuff Bracelet` is the approved media fixture.
Its source image is a rights-safe synthetic catalog photograph generated for
Coordinate Studio and uploaded to the Shopify development store. The same
immutable render is visible in product setup, calibration, storefront preview,
and cart evidence under `output/shopify-app-store/screenshots/evidence/`.

Use the public Statue of Liberty coordinates `40.689249, -74.0445` and the
synthetic date `JUL 4 · 2026` when a location is visible. Do not replace the
product image or registration between related screenshots. Raw evidence is not
the final App Store upload until it has been captured or framed at Shopify's
current template dimensions and reviewed for browser/admin chrome.

## Feature media

Use a 1600 × 900 PNG unless a polished feature video is ready. The static image
should show one dominant shopper preview beside a smaller production SVG/QC
panel on a warm neutral background.

**Headline:** Sell location-personalized products

**Supporting line:** From shopper-approved engraving preview to private production SVG

Keep copy large and minimal. Do not include prices, reviews, ratings, competitor
names, Shopify logos, browser chrome, heavy textures, or simulated performance
statistics. Every visible product and interface state must come from the release
candidate.

## Desktop screenshots

Capture at the Shopify template dimensions with browser UI and desktop
backgrounds cropped out. Upload the first three at minimum; five provide a more
complete conversion story.

1. **Product import and calibration**
   - Show a selected product and variant using its real imported image.
   - Show physical engraving dimensions, safe margin, and approved placement.
   - Alt text: `Import products and calibrate engraving areas`
2. **Shopper personalization and preview**
   - Show the same product image, a synthetic location, personalization fields,
     coordinate formatting, and an in-safe-area engraving preview.
   - Alt text: `Shopper location personalization and engraving preview`
3. **Paid design production workflow**
   - Show the immutable approved design, job status, SVG action, and quality
     checks without buyer identity or private order data.
   - Alt text: `Paid design production queue and SVG quality checks`
4. **Approved product placement**
   - Show the product image and safe-area overlay matching screenshot two.
   - Alt text: `Approved product image with safe engraving placement`
5. **Private SVG review**
   - Show the export preview, version, and operator download action.
   - Alt text: `Private production SVG review and download`

## Feature video

If a feature video replaces the image, keep it under three minutes and use an
unlisted, non-monetized video with comments disabled. Focus on buyer impact:

1. Select an engraving-ready product.
2. Enter a meaningful location and approve the preview.
3. Add the real variant to Shopify cart.
4. Show the paid design entering the production queue.
5. Generate and review the private SVG.

## Reviewer screencast

Record a separate 3–8 minute unlisted screencast. Aim for six minutes:

- **0:00–0:35:** Install from Shopify, approve scopes, and land in embedded App Home.
- **0:35–1:05:** Select the hosted review plan and return to the app.
- **1:05–2:00:** Import the prepared product and verify image, variant, millimeters, safe margin, templates, and placement.
- **2:00–2:25:** Enable the theme app block from the theme editor.
- **2:25–3:25:** Enter a synthetic location, personalize the product, approve the preview, and add the real variant to cart.
- **3:25–4:05:** Complete Shopify test checkout and return to Orders.
- **4:05–5:05:** Review the immutable design, create the production SVG, complete quality checks, and finish the job.
- **5:05–5:35:** Pause and resume personalization while ordinary Shopify purchasing remains available.
- **5:35–6:00:** Show reinstall recovery and the operational/privacy boundary.

Use clear English narration, no background music, and no loud ambient noise.
Blur credentials before editing, and replace all buyer details and private
coordinates with synthetic values.

## Media acceptance checklist

- [x] Feature asset is 1600 × 900 and uses shipped product/UI states.
- [x] Three browser-chrome-free desktop candidates are framed at 1600 × 900.
- [x] Replace the cart backup with the final paid-production queue/SVG/QC shot.
- [x] Every planned screenshot has matching alt text of 64 characters or fewer.
- [x] No buyer identity, credentials, access tokens, private coordinates, or real order data appear.
- [x] Product images, engraving placement, and preview remain identical across related shots.
- [x] No testimonials, rankings, guarantees, or unsupported claims appear in media.
- [x] All three upload screenshots are unique shipped views, satisfying the
      image-uniqueness rule enforced since March 26, 2026.
- [ ] Reviewer screencast covers merchant and customer flows in 3–8 minutes.

## Generated files

- `output/shopify-app-store/final-media/coordinate-studio-feature-media-1600x900.png`
- `output/shopify-app-store/final-media/screenshots/01-merchant-product-calibration.jpg`
- `output/shopify-app-store/final-media/screenshots/02-shopper-approved-design.jpg`
- `output/shopify-app-store/final-media/screenshots/03-paid-production-svg-qc.jpg`

The cart handoff remains as evidence-only screenshot 04 and must not replace
the final paid-production upload. Exact dimensions, byte sizes, hashes, order,
and alt text are locked in `shopify-app-store-upload-manifest.json`.
