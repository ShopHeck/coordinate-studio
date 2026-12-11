import { describe, expect, it } from "vitest";
import { buildShopifyOnboarding } from "@/lib/domain/storefront/shopify-onboarding";

const empty = { planVerified: false, importedProducts: 0, calibratedProducts: 0, publishedReadyProducts: 0, readyProductionFiles: 0 };

describe("merchant setup evidence", () => {
  it("directs a new store to a plan without inventing product completion", () => {
    const result = buildShopifyOnboarding(empty);
    expect(result.completedCount).toBe(1);
    expect(result.nextStepId).toBe("plan");
    expect(result.steps.find((step) => step.id === "calibrate")?.status).toBe("blocked");
  });
  it("uses persisted calibration and publication, not import alone", () => {
    const result = buildShopifyOnboarding({ ...empty, planVerified: true, importedProducts: 2 });
    expect(result.nextStepId).toBe("calibrate");
    expect(result.steps.find((step) => step.id === "publish")?.status).toBe("blocked");
  });
  it("never mistakes production history for current theme placement", () => {
    const result = buildShopifyOnboarding({ planVerified: true, importedProducts: 2, calibratedProducts: 2, publishedReadyProducts: 2, readyProductionFiles: 2 });
    expect(result.completedCount).toBe(6);
    expect(result.nextStepId).toBe("theme");
    expect(result.themePlacementVerified).toBe(false);
    expect(result.steps.find((step) => step.id === "theme")?.status).toBe("unverified");
  });
  it("shows renewed action after a product is unpublished or a plan expires", () => {
    const result = buildShopifyOnboarding({ ...empty, importedProducts: 1, calibratedProducts: 1, readyProductionFiles: 1 });
    expect(result.nextStepId).toBe("plan");
    expect(result.steps.find((step) => step.id === "publish")?.status).toBe("blocked");
  });
});
