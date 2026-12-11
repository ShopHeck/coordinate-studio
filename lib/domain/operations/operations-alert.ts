import { z } from "zod";

export const operationsAlertSeveritySchema = z.enum(["warning", "critical"]);
export const operationsAlertEnvironmentSchema = z.enum(["staging", "production"]);

export const operationsAlertCodeSchema = z.string().regex(/^[A-Z][A-Z0-9_]{2,80}$/);

export const operationsAlertMetricsSchema = z.record(
  z.string().regex(/^[a-z][A-Za-z0-9]{0,63}$/),
  z.number().int().nonnegative(),
).refine((metrics) => Object.keys(metrics).length <= 20, "At most 20 aggregate metrics are allowed.");

export const operationsAlertInputSchema = z.object({
  severity: operationsAlertSeveritySchema,
  code: operationsAlertCodeSchema,
  metrics: operationsAlertMetricsSchema,
}).strict();

export const operationsAlertEnvelopeSchema = operationsAlertInputSchema.extend({
  schema_version: z.literal(1),
  service: z.literal("coordinate-studio"),
  environment: operationsAlertEnvironmentSchema,
  occurred_at: z.string().datetime({ offset: true }),
}).strict();

export const stagingOperationsAlertEnvelopeSchema = operationsAlertEnvelopeSchema.extend({
  environment: z.literal("staging"),
}).strict();

export const operationsAlertReceiptSchema = z.object({
  accepted: z.literal(true),
  receipt_id: z.string().uuid(),
}).strict();

export type OperationsAlertInput = z.infer<typeof operationsAlertInputSchema>;
export type OperationsAlertEnvelope = z.infer<typeof operationsAlertEnvelopeSchema>;
export type StagingOperationsAlertEnvelope = z.infer<typeof stagingOperationsAlertEnvelopeSchema>;

export function isFreshOperationsAlert(occurredAt: string, now: Date, toleranceMinutes = 10) {
  const age = Math.abs(now.getTime() - new Date(occurredAt).getTime());
  return age <= toleranceMinutes * 60_000;
}
