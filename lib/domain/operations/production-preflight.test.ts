import { describe, expect, it } from "vitest";

import { evaluateProductionPreflight } from "@/lib/domain/operations/production-preflight";

const accepted = {
  origin: "https://studio.ourcoordinates.com" as const,
  endpoints: {
    health: true,
    privacy: true,
    terms: true,
    support: true,
    dataDeletion: true,
    faq: true,
    merchantSetup: true,
    changelog: true,
    robots: true,
    sitemap: true,
    privacyWorkerRejectsAnonymous: true,
    billingWorkerRejectsAnonymous: true,
  },
  integrations: {
    database: true,
    supabase: true,
    productionStorage: true,
    privacyWorker: true,
    mapbox: true,
    shopify: true,
    shopifyAppPricing: true,
    shopifyAppEvents: true,
    operationsAlerts: true,
  },
};

describe("production preflight", () => {
  it("accepts only when every Shopify production boundary is ready", () => {
    expect(evaluateProductionPreflight(accepted).passed).toBe(true);
  });

  it("fails when scheduling or external alerting is not configured", () => {
    const result = evaluateProductionPreflight({
      ...accepted,
      integrations: {
        ...accepted.integrations,
        privacyWorker: false,
        operationsAlerts: false,
      },
    });
    expect(result.passed).toBe(false);
    expect(result.checks).toContainEqual({ key: "integration_privacyWorker", passed: false });
    expect(result.checks).toContainEqual({ key: "integration_operationsAlerts", passed: false });
  });
});
