# Coordinate Studio reviewer screencast script

**Target length:** 6 minutes  
**Audience:** Shopify App Review  
**Language:** English  
**Build:** immutable release candidate promoted only after owner approval

## Completed recording

- **Recorded:** August 18, 2026
- **Duration:** 3 minutes 35 seconds
- **Visibility:** Unlisted; accessible without requesting permission
- **Reviewer URL:** <https://youtu.be/0yhoRSwQs8Q>
- **Shopify status:** Saved in App testing information; the listing's missing-screencast issue cleared
- **Replay result:** The rendered file passed video, audio, and duration verification before upload

Record this as one clear walkthrough. Use Shopify's protected testing fields
for store access and test-payment instructions. Never speak, display, or paste
credentials. Use only the prepared synthetic product and the public Statue of
Liberty location.

| Time | Show | Narration and acceptance point |
| --- | --- | --- |
| 0:00–0:35 | Install from the Shopify review link and approve scopes | “Coordinate Studio requests only product read, order read, and app-proxy access. Installation opens the embedded App Home; there is no separate app login or shop-domain form.” |
| 0:35–1:05 | Shopify-hosted plan selection and return | “Plan selection and approval stay on Shopify. The app verifies Shopify’s canonical subscription before enabling plan features.” Do not claim metered overages unless the meter has passed live acceptance. |
| 1:05–2:00 | Products, imported bracelet, variant calibration | “The merchant selects products to personalize, keeps the imported variant and image, enters physical millimeter dimensions and safe margins, chooses templates, and approves an immutable render profile.” Show the identical bracelet render used on the storefront. |
| 2:00–2:25 | Theme editor with app block | “The theme app block is enabled from Shopify’s theme editor. Ordinary Shopify purchasing remains available when personalization is unavailable.” |
| 2:25–3:25 | Password-protected review storefront and designer | Use the credential from Shopify's protected testing field without displaying or narrating it. “The shopper enters the public test location, selects coordinate formatting, adds the synthetic date, confirms spelling and location, approves the product-specific preview, and adds the real Shopify variant to cart.” Show the same calibrated image and no private buyer data. |
| 3:25–4:05 | Shopify cart and test checkout | “Shopify remains authoritative for price, checkout, payment, customer records, and fulfillment. Coordinate Studio receives the paid design reference only after the verified order event.” |
| 4:05–5:05 | Orders and production | “Only Shopify-paid designs enter production. The approved snapshot is immutable. The operator advances the explicit job state, generates a private checksum-backed SVG, downloads it through authorized access, records quality control, and completes the job.” |
| 5:05–5:35 | Pause and resume personalization | “A merchant can pause the app experience without disabling ordinary Shopify purchasing. An unavailable or uncalibrated product cannot start a design session.” |
| 5:35–6:00 | Operations and privacy boundaries | “Operations show stable aggregate status codes rather than buyer details. Refunds stop unstarted work and warn on active or completed work. Uninstall revokes the connection; reinstall requires fresh Shopify authority.” |

## Recording acceptance

- Duration is 3–8 minutes and the unlisted link is accessible without requesting permission.
- Browser chrome is shown only where it proves Shopify Admin/theme/store context;
  credentials, bookmarks, unrelated tabs, and personal profiles are hidden.
- No buyer identity, private coordinates, access tokens, store passwords, or
  raw webhook bodies appear.
- The storefront path is shown in current desktop Chrome and one current mobile
  viewport; record any additional browser/device evidence requested by the
  applicable category checks.
- Every step is replayed successfully against the same deployed build after the
  recording. Do not edit around failures.
- The video title and description identify the build date and Coordinate Studio
  reviewer flow without promotional claims, prices, ratings, or testimonials.
