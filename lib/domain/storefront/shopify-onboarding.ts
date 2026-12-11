export type ShopifyOnboardingStep = {
  id: string;
  title: string;
  status: "complete" | "action_required" | "blocked" | "unverified";
  detail: string;
  href: string;
  actionLabel: string;
};

/** Presentation only: these steps never grant entitlements or publish products. */
export function buildShopifyOnboarding(input: {
  planVerified: boolean;
  importedProducts: number;
  calibratedProducts: number;
  publishedReadyProducts: number;
  readyProductionFiles: number;
}) {
  const imported = input.importedProducts > 0;
  const calibrated = input.calibratedProducts > 0;
  const published = input.publishedReadyProducts > 0;
  const steps: ShopifyOnboardingStep[] = [
    { id: "connection", title: "Connect your Shopify store", status: "complete", detail: "Your store and workspace have been verified through Shopify.", href: "#shopify-home", actionLabel: "View workspace" },
    { id: "plan", title: "Choose and verify your plan", status: input.planVerified ? "complete" : "action_required", detail: input.planVerified ? "Shopify has verified your current plan." : "Choose a plan or refresh its verification in Plan and usage.", href: "#shopify-billing", actionLabel: "Review plan" },
    { id: "import", title: "Import your first product", status: imported ? "complete" : "action_required", detail: imported ? `${input.importedProducts} products imported. You can add more later.` : "Choose one product you already engrave, with a clear product photo.", href: "#shopify-products", actionLabel: "Select products" },
    { id: "calibrate", title: "Approve the engraving preview", status: calibrated ? "complete" : imported ? "action_required" : "blocked", detail: calibrated ? `${input.calibratedProducts} products have approved, ready-to-publish calibration.` : "Measure the engraving area, align it to the photo, save, and approve each active variant.", href: "#shopify-products", actionLabel: "Open calibration" },
    { id: "publish", title: "Publish a calibrated product", status: published ? "complete" : calibrated && input.planVerified ? "action_required" : "blocked", detail: published ? `${input.publishedReadyProducts} calibrated products are published.` : "Publish from Product setup when the preview and plan are ready.", href: "#shopify-products", actionLabel: "Review publication" },
    { id: "theme", title: "Check the designer on your storefront", status: published ? "unverified" : "blocked", detail: "Manual check: add and save the app block on the intended product template, then test desktop and mobile. Opening the editor does not verify placement.", href: "/merchant-setup#theme", actionLabel: "Theme setup instructions" },
    { id: "production", title: "Review your first paid-design SVG", status: input.readyProductionFiles > 0 ? "complete" : published ? "action_required" : "blocked", detail: input.readyProductionFiles > 0 ? "A Shopify-paid design has a ready SVG. Check its physical dimensions before engraving." : "Complete an approved design through a supported test order, review the paid job, and generate its SVG.", href: "#shopify-production", actionLabel: "Open production queue" },
  ];
  const next = steps.find((step) => step.status === "action_required" || step.status === "unverified");
  return { steps, completedCount: steps.filter((step) => step.status === "complete").length, totalCount: steps.length, nextStepId: next?.id ?? null, themePlacementVerified: false as const };
}
