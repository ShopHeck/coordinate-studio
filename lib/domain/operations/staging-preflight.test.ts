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
    faq: true,
    shopifySetup: true,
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
    const result = evaluateStagingPreflight(accepted, false);
    expect(result.passed).toBe(true);
    expect(result.checks).toContainEqual({ key: "faq", passed: true });
    expect(result.checks).toContainEqual({ key: "shopifySetup", passed: true });
    expect(result.checks).toContainEqual({ key: "robots", passed: true });
    expect(result.checks).toContainEqual({ key: "sitemap", passed: true });
  });

  it("blocks submission mode until App Pricing and external alerts are configured", () => {
    const result = evaluateStagingPreflight(accepted, true);
    expect(result.passed).toBe(false);
    expect(result.checks).toContainEqual({ key: "integration_shopifyAppPricing", passed: false });
    expect(result.checks).toContainEqual({ key: "integration_operationsAlerts", passed: false });
    expect(result.preSubmissionEvidenceStillRequired).not.toContain("protected_data_approval");
    expect(result.preSubmissionEvidenceStillRequired).not.toContain("buyer_to_svg_rehearsal");
    expect(result.preSubmissionEvidenceStillRequired).not.toContain("shopify_compliance_delivery_log");
    expect(result.preSubmissionEvidenceStillRequired).not.toContain("listing_assets_and_reviewer_screencast");
    expect(result.preSubmissionEvidenceStillRequired).toContain("reviewer_screencast");
    expect(result.preSubmissionEvidenceStillRequired).toContain("review_store_access_instructions");
    expect(result.reviewCompletionEvidenceStillRequired).toEqual(["protected_data_approval"]);
  });
});
