import { z } from "zod";

export const stagingPreflightInputSchema = z.object({
  appEnv: z.literal("staging"),
  origin: z.string().url().refine((value) => value.includes("staging")),
  endpoints: z.object({
    health: z.boolean(),
    privacy: z.boolean(),
    terms: z.boolean(),
    support: z.boolean(),
    dataDeletion: z.boolean(),
    faq: z.boolean(),
    shopifySetup: z.boolean(),
    changelog: z.boolean(),
    robots: z.boolean(),
    sitemap: z.boolean(),
    privacyWorkerRejectsAnonymous: z.boolean(),
    billingWorkerRejectsAnonymous: z.boolean(),
  }),
  integrations: z.object({
    database: z.boolean(),
    supabase: z.boolean(),
    productionStorage: z.boolean(),
    privacyWorker: z.boolean(),
    mapbox: z.boolean(),
    shopify: z.boolean(),
    shopifyAppPricing: z.boolean(),
    shopifyAppEvents: z.boolean(),
    operationsAlerts: z.boolean(),
  }),
  database: z.object({
    activeShopifyTenants: z.number().int().nonnegative(),
    protectedOperationalTables: z.boolean(),
    failedWebhooks24h: z.number().int().nonnegative(),
    stalledWebhooks: z.number().int().nonnegative(),
    durableDeadLetters: z.number().int().nonnegative(),
    usageDeadLetters: z.number().int().nonnegative(),
    staleUsageEvents: z.number().int().nonnegative(),
    subscriptionSyncErrors: z.number().int().nonnegative(),
    overduePrivacyRequests: z.number().int().nonnegative(),
  }),
});

export type StagingPreflightInput = z.infer<typeof stagingPreflightInputSchema>;

export function evaluateStagingPreflight(input: StagingPreflightInput, strict: boolean) {
  const checks = [
    { key: "canonical_staging_origin", passed: input.appEnv === "staging" && input.origin.includes("staging") },
    ...Object.entries(input.endpoints).map(([key, passed]) => ({ key, passed })),
    ...(["database", "supabase", "productionStorage", "privacyWorker", "mapbox", "shopify", "shopifyAppEvents"] as const)
      .map((key) => ({ key: `integration_${key}`, passed: input.integrations[key] })),
    { key: "two_store_tenant_isolation_fixture", passed: input.database.activeShopifyTenants >= 2 },
    { key: "operational_tables_server_only", passed: input.database.protectedOperationalTables },
  ];
  const submissionChecks = [
    { key: "integration_shopifyAppPricing", passed: input.integrations.shopifyAppPricing },
    { key: "integration_operationsAlerts", passed: input.integrations.operationsAlerts },
    { key: "no_failed_webhooks_24h", passed: input.database.failedWebhooks24h === 0 },
    { key: "no_stalled_webhooks", passed: input.database.stalledWebhooks === 0 },
    { key: "no_durable_dead_letters", passed: input.database.durableDeadLetters === 0 },
    { key: "no_usage_dead_letters", passed: input.database.usageDeadLetters === 0 },
    { key: "no_stale_usage_events", passed: input.database.staleUsageEvents === 0 },
    { key: "no_subscription_sync_errors", passed: input.database.subscriptionSyncErrors === 0 },
    { key: "no_overdue_privacy_requests", passed: input.database.overduePrivacyRequests === 0 },
  ];
  const evaluated = strict ? [...checks, ...submissionChecks] : checks;
  return {
    mode: strict ? "submission" as const : "infrastructure" as const,
    passed: evaluated.every(({ passed }) => passed),
    checks: evaluated,
    preSubmissionEvidenceStillRequired: [
      "billing_partner_authority",
      "billing_lifecycle_matrix",
      "billable_app_event",
      "exact_candidate_production_promotion",
      "legal_approval",
      "monitored_support_privacy_inbox",
      "production_operations_alerts",
      "provider_restore_deletion_replay",
      "review_product_end_to_end_replay",
      "review_store_access_instructions",
      "reviewer_screencast",
    ],
    reviewCompletionEvidenceStillRequired: ["protected_data_approval"],
  };
}
