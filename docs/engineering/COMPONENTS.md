# Component inventory

## UI primitives

shadcn-compatible primitives live in `components/ui` and use CSS variables/tokens. `Button` and `Badge` are currently shared primitives; add `Input`, `Label`, `Select`, `Dialog`, `Drawer`, `Tabs`, `Tooltip`, `Toast`, `Table`, `Skeleton`, `Alert`, and `Progress` only as features require them.

Primitives own semantics, focus, keyboard behavior, disabled/loading states, and visual variants. They do not fetch data or know domain roles.

## Customer compositions

| Component | Responsibility | Key contract |
| --- | --- | --- |
| `SiteHeader` | Public navigation and primary CTA | Responsive, no tenant secrets |
| `ProductCard` | Merchandising summary | Product/variant view model |
| `LocationDesigner` | Sprint 2 product/location/save orchestration | Persistent catalog and guest project DTOs |
| `LocationMap` | Lazy Mapbox map, click/drag pin, fallback panel | Public token + coordinate callback |
| `DesignerPreview` | Product engraving composition preview | Product/coordinate view model |
| `ProductVariantPicker` | Valid material/color/size selection | Server availability and price |
| `DesignerStepper` | Guided step context | Current/complete/error step |
| `LocationSearch` | Debounced normalized place results | Map adapter result DTO |
| `MapPinEditor` | Pin drag, nudge, manual entry | Implemented within `LocationDesigner`/`LocationMap`; extract in Sprint 3 if reused |
| `CoordinateFormatPicker` | Six formats with preview | Pure coordinate formatter |
| `DesignStudio` | Sprint 3 save/approve/claim/archive orchestration | Project DTO + published compatible templates |
| `TemplateGallery` | Compatible template versions | Implemented within `DesignStudio`; published template summaries |
| `PersonalizationPanel` | Slot-aware constrained controls | Implemented within `DesignStudio`; strict personalization schema |
| `DesignCanvas` | Responsive 2D production proof | Server-reproducible design document; dynamically loaded |
| `SafeAreaOverlay` | Geometry feedback | Implemented within `DesignCanvas`; engraving area/margins |
| `ProductMockup` | Canonical physical product renderer shared by catalog, selection, marketing preview, cart, and live engraving proof | Uses the seeded model or one approved immutable storefront asset plus bounded render transform; accepts a deterministic canvas child |
| `ApprovalChecklist` | Explicit spelling/date/location approval | Current project version |
| `CartExperience` | Load/reprice cart, quantity/remove actions, pending-checkout recovery | Owner-scoped cart DTO + expected version |
| `CheckoutExperience` | Email, stable retry key, Stripe handoff, resume/cancel state | Server-priced cart; hosted-provider URL only |
| `OrderConfirmation` | Poll verified order/payment state and show terminal outcome | Guest/account owner-scoped order DTO |

`MagicLinkForm` is the only browser-facing Supabase auth component. It requests a one-time email link and never performs project transfer itself; claiming is a separate server-authorized action. It preserves the standalone Shopify development return path. The embedded public-app boundary authenticates with Shopify session tokens before loading merchant data and does not use this form.

## Merchant acquisition and setup

| Composition | Responsibility | Key contract |
| --- | --- | --- |
| `MerchantHeader` | Workflow, plan, setup-guide, and Shopify installation navigation | Public listing URL from the shared merchant offer; separate from existing customer navigation |
| Merchant homepage | Explain personalization and reviewed SVG workflow, show approved prices and trial/usage disclosures | Prices derive from existing billing entitlements; example preview explicitly labeled; no invented testimonials or outcomes |
| Merchant setup guide | First-product instructions, theme-placement check, safe testing, private SVG review, and troubleshooting | Public guidance only; never requests credentials or claims to operate the laser |
| Embedded setup checklist | Show completed, actionable, blocked, and unverified setup stages | Read-only server-derived store-scoped evidence from `/api/v1/shopify/onboarding`; no completion fabricated from button clicks; current theme placement remains manual |

## Operator compositions

| Component | Responsibility | Status |
| --- | --- | --- |
| `OperatorShell` | Active tenant identity, role, authorized navigation | Implemented |
| `StaffAccessPanel` | Honest sign-in/membership/capability denial state | Implemented |
| `ProductionQueue` | Keyboard-readable tenant job rows/cards | Implemented |
| `StorefrontOrderReviewQueue` | Operator-visible Shopify paid-line issues with production explicitly blocked | Shopify Sprint 10 implemented |
| `ProductionJobActions` | Machine/notes, valid versioned transitions, QC, export/download | Implemented |
| Order review composition | Immutable snapshot, product, coordinates, geometry | Implemented in server page; extract when reused |
| Production file panel | Generate/list/download versioned exports | Implemented within `ProductionJobActions` |
| Machine preset picker | Active compatible machine choice | Implemented within `ProductionJobActions` |
| QC checklist | Required checks and failure reason | Implemented within `ProductionJobActions` |
| Audit timeline | Human-readable privileged production history | Implemented in order detail server page |
| Queue filters | Server-backed status/search/assignee filters | Sprint 6 enhancement |
| `ShopifyCatalogManager` | Standalone development OAuth/reconnect, live provider search/selection, import status, draft readiness | Implemented and retained for development/regression coverage |
| `ShopifyCalibrationStudio` | Imported product/variant calibration against immutable source media, material/templates, physical geometry, bounded transform, approval, readiness, publication | Shopify 8 implemented on `/dashboard/products`; the embedded `/shopify` client provides the same workflow through App Bridge |
| `ShopifyBillingSummary` | Verified plan, billing state, included/committed export usage, projected overage units, Shopify-hosted plan link, and explicit refresh | Implemented in embedded `/shopify`; saved details render before an automatic refresh and remain explicitly unverified on refresh failure. Initial failures replace loading placeholders with retry guidance. Fixed-category diagnostics exclude response bodies and credentials. Partner API state remains the only authority |

## Shopify storefront extension

| Component | Responsibility | Contract |
| --- | --- | --- |
| `coordinate-studio.liquid` | Product-template app block and accessible three-step shopper structure | Receives only Liquid product/variant IDs and non-sensitive merchant copy |
| `coordinate-studio.js` | Signed-proxy session, place search, deterministic preview, approval, variant refresh, and Shopify Ajax cart handoff | Never receives merchant credentials, tenant IDs, price authority, raw SVG, or production state |
| `coordinate-studio.css` | Responsive maker-proof presentation and graceful theme-contained failure state | 44px targets, visible focus, reduced motion, mobile single-column proof |

## Kiosk compositions

`KioskShell`, `KioskProductGrid`, `KioskDesigner`, `SessionTimeoutWarning`, `PickupContactForm`, and `QrHandoff` reuse domain/application services but use larger targets, reduced navigation, explicit reset, and location-scoped catalog/ready time.

## State ownership

- URL: shareable filters, route IDs, non-sensitive navigation state
- Server: identity, tenant, roles, catalog, projects, prices, orders, jobs
- Client component: transient canvas interaction and optimistic draft state
- Indexed device storage: only recoverable unsaved draft/session pointer, encrypted or minimized; never payment authority
- Provider: payment/auth identity only through verified server adapters

## Accessibility acceptance

Every interactive component defines label, keyboard path, visible focus, disabled/loading behavior, error association, touch sizing, and reduced-motion behavior. Canvas drag controls must have numeric/nudge alternatives and a screen-reader summary.
