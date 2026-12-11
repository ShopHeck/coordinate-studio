import { describe, expect, it } from "vitest";

import {
  isFreshOperationsAlert,
  operationsAlertEnvelopeSchema,
  stagingOperationsAlertEnvelopeSchema,
} from "@/lib/domain/operations/operations-alert";

const validAlert = {
  schema_version: 1,
  service: "coordinate-studio",
  environment: "staging",
  occurred_at: "2026-08-01T12:00:00.000Z",
  severity: "warning",
  code: "STAGING_SUBMISSION_ALERT_TEST",
  metrics: { syntheticFailures: 1 },
} as const;

describe("operations alert boundary", () => {
  it("accepts the aggregate staging contract", () => {
    expect(stagingOperationsAlertEnvelopeSchema.parse(validAlert)).toEqual(validAlert);
    expect(operationsAlertEnvelopeSchema.parse({
      ...validAlert,
      environment: "production",
    }).environment).toBe("production");
  });

  it("rejects identity, coordinate, payload, and token fields", () => {
    for (const key of ["email", "coordinates", "payload", "token"]) {
      expect(stagingOperationsAlertEnvelopeSchema.safeParse({ ...validAlert, [key]: "private" }).success).toBe(false);
    }
  });

  it("allows only numeric aggregate metrics", () => {
    expect(stagingOperationsAlertEnvelopeSchema.safeParse({
      ...validAlert,
      metrics: { buyerEmail: "buyer@example.com" },
    }).success).toBe(false);
  });

  it("rejects stale and future replay outside the tolerance", () => {
    const now = new Date("2026-08-01T12:00:00.000Z");
    expect(isFreshOperationsAlert(validAlert.occurred_at, now)).toBe(true);
    expect(isFreshOperationsAlert("2026-08-01T11:49:59.000Z", now)).toBe(false);
    expect(isFreshOperationsAlert("2026-08-01T12:10:01.000Z", now)).toBe(false);
  });
});
