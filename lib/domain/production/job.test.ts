import { describe, expect, it } from "vitest";

import {
  assertProductionJobTransition,
  canGenerateProductionExport,
  canTransitionProductionJob,
  qualityControlSchema,
} from "./job";

describe("production job state machine", () => {
  it("allows the controlled happy path and keeps terminal states closed", () => {
    expect(canTransitionProductionJob("QUEUED", "READY")).toBe(true);
    expect(canTransitionProductionJob("READY", "ENGRAVING")).toBe(true);
    expect(canTransitionProductionJob("ENGRAVING", "QUALITY_CONTROL")).toBe(true);
    expect(canTransitionProductionJob("QUALITY_CONTROL", "PASSED")).toBe(true);
    expect(canTransitionProductionJob("PASSED", "COMPLETED")).toBe(true);
    expect(canTransitionProductionJob("COMPLETED", "READY")).toBe(false);
    expect(() => assertProductionJobTransition("QUEUED", "COMPLETED")).toThrow(
      "INVALID_PRODUCTION_JOB_TRANSITION",
    );
  });

  it("requires complete checks for a pass and a reason for a failure", () => {
    expect(qualityControlSchema.safeParse({
      expectedVersion: 1,
      result: "PASS",
      checks: { spelling: true, placement: true, finish: false },
    }).success).toBe(false);
    expect(qualityControlSchema.safeParse({
      expectedVersion: 1,
      result: "FAIL",
      checks: { spelling: true, placement: false, finish: true },
    }).success).toBe(false);
    expect(qualityControlSchema.safeParse({
      expectedVersion: 1,
      result: "PASS",
      checks: { spelling: true, placement: true, finish: true },
    }).success).toBe(true);
  });

  it("does not export an unreviewed or cancelled job", () => {
    expect(canGenerateProductionExport("QUEUED")).toBe(false);
    expect(canGenerateProductionExport("NEEDS_REVIEW")).toBe(false);
    expect(canGenerateProductionExport("READY")).toBe(true);
    expect(canGenerateProductionExport("CANCELLED")).toBe(false);
  });
});

