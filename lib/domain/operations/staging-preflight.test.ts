import { describe, expect, it } from "vitest";

import { evaluateStagingPreflight, type StagingPreflightInput } from "@/lib/domain/operations/staging-preflight";

const accepted: StagingPreflightInput = {
  appEnv: "staging",
  origin: "https://staging-studio.ourcoordinates.com",
  endpoints: {
    health: true,
    privacy: true,
    terms: true,
    support: true,
    dataDeletion: true,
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
    shopifyAppPricing: false,
    shopifyAppEvents: true,
    operationsAlerts: false,
  },
  database: {
    activeShopifyTenants: 2,
    protectedOperationalTables: true,
    failedWebhooks24h: 0,
    stalledWebhooks: 0,
    durableDeadLetters: 0,
    usageDeadLetters: 0,
    staleUsageEvents: 0,
    subscriptionSyncErrors: 0,
    overduePrivacyRequests: 0,
  },
};

describe("staging preflight", () => {
  it("allows infrastructure acceptance while Partner pricing remains external", () => {
    expect(evaluateStagingPreflight(accepted, false).passed).toBe(true);
  });

  it("blocks submission mode until App Pricing and external alerts are configured", () => {
    const result = evaluateStagingPreflight(accepted, true);
    expect(result.passed).toBe(false);
    expect(result.checks).toContainEqual({ key: "integration_shopifyAppPricing", passed: false });
    expect(result.checks).toContainEqual({ key: "integration_operationsAlerts", passed: false });
  });
});
