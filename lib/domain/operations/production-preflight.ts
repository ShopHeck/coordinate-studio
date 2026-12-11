import { z } from "zod";

export const productionPreflightInputSchema = z.object({
  origin: z.literal("https://studio.ourcoordinates.com"),
  endpoints: z.record(z.string().min(1), z.boolean()),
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
});

export type ProductionPreflightInput = z.infer<typeof productionPreflightInputSchema>;

export function evaluateProductionPreflight(input: ProductionPreflightInput) {
  const parsed = productionPreflightInputSchema.parse(input);
  const checks = [
    { key: "canonical_production_origin", passed: true },
    ...Object.entries(parsed.endpoints).map(([key, passed]) => ({ key, passed })),
    ...Object.entries(parsed.integrations).map(([key, passed]) => ({
      key: `integration_${key}`,
      passed,
    })),
  ];
  return {
    passed: checks.every(({ passed }) => passed),
    checks,
  };
}
