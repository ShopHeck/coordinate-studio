import { z } from "zod";

export const productionJobStatuses = [
  "QUEUED",
  "NEEDS_REVIEW",
  "READY",
  "ENGRAVING",
  "QUALITY_CONTROL",
  "PASSED",
  "FAILED",
  "COMPLETED",
  "CANCELLED",
] as const;

export const productionJobStatusSchema = z.enum(productionJobStatuses);
export type ProductionJobStatusValue = z.infer<typeof productionJobStatusSchema>;

const transitions: Record<ProductionJobStatusValue, ReadonlySet<ProductionJobStatusValue>> = {
  QUEUED: new Set(["NEEDS_REVIEW", "READY", "CANCELLED"]),
  NEEDS_REVIEW: new Set(["READY", "CANCELLED"]),
  READY: new Set(["NEEDS_REVIEW", "ENGRAVING", "CANCELLED"]),
  ENGRAVING: new Set(["QUALITY_CONTROL", "FAILED"]),
  QUALITY_CONTROL: new Set(["PASSED", "FAILED"]),
  PASSED: new Set(["COMPLETED"]),
  FAILED: new Set(["READY", "CANCELLED"]),
  COMPLETED: new Set(),
  CANCELLED: new Set(),
};

export const transitionProductionJobSchema = z.object({
  expectedVersion: z.number().int().positive(),
  status: productionJobStatusSchema,
  internalNotes: z.string().trim().max(2_000).optional(),
  machineProfileId: z.string().uuid().nullable().optional(),
}).strict().superRefine((value, context) => {
  if (["NEEDS_REVIEW", "FAILED", "CANCELLED"].includes(value.status) && !value.internalNotes) {
    context.addIssue({ code: "custom", message: "An operator note is required for this status." });
  }
});

export const qualityControlSchema = z.object({
  expectedVersion: z.number().int().positive(),
  result: z.enum(["PASS", "FAIL"]),
  checks: z.object({
    spelling: z.boolean(),
    placement: z.boolean(),
    finish: z.boolean(),
  }).strict(),
  failureReason: z.string().trim().max(1_000).optional(),
}).strict().superRefine((value, context) => {
  if (value.result === "PASS" && !Object.values(value.checks).every(Boolean)) {
    context.addIssue({ code: "custom", message: "Every quality-control check must pass." });
  }
  if (value.result === "FAIL" && !value.failureReason) {
    context.addIssue({ code: "custom", message: "A failure reason is required." });
  }
});

export const createProductionExportSchema = z.object({
  jobId: z.string().uuid(),
  expectedVersion: z.number().int().positive(),
  idempotencyKey: z.string().uuid(),
}).strict();

export function canTransitionProductionJob(
  current: ProductionJobStatusValue,
  next: ProductionJobStatusValue,
) {
  return transitions[current].has(next);
}

export function assertProductionJobTransition(
  current: ProductionJobStatusValue,
  next: ProductionJobStatusValue,
) {
  if (!canTransitionProductionJob(current, next)) {
    throw new Error("INVALID_PRODUCTION_JOB_TRANSITION");
  }
}

export function canGenerateProductionExport(status: ProductionJobStatusValue) {
  return new Set<ProductionJobStatusValue>([
    "READY",
    "ENGRAVING",
    "QUALITY_CONTROL",
    "PASSED",
    "FAILED",
    "COMPLETED",
  ]).has(status);
}
