import { describe, expect, it } from "vitest";

import { resolvePrivacyRequestSchema } from "@/lib/domain/privacy/request";

describe("privacy request resolution input", () => {
  it("requires literal confirmation and a version", () => {
    expect(resolvePrivacyRequestSchema.safeParse({
      action: "ERASURE_CONFIRMED",
      expectedVersion: 2,
      confirmation: true,
    }).success).toBe(true);
    expect(resolvePrivacyRequestSchema.safeParse({
      action: "ERASURE_CONFIRMED",
      expectedVersion: 2,
      confirmation: false,
    }).success).toBe(false);
  });

  it("requires a review date and meaningful reason for legal holds", () => {
    expect(resolvePrivacyRequestSchema.safeParse({
      action: "PLACE_LEGAL_HOLD",
      expectedVersion: 1,
      confirmation: true,
      reason: "Active payment dispute requires temporary preservation.",
      reviewAt: "2026-08-29T12:00:00.000Z",
    }).success).toBe(true);
    expect(resolvePrivacyRequestSchema.safeParse({
      action: "PLACE_LEGAL_HOLD",
      expectedVersion: 1,
      confirmation: true,
      reason: "hold",
      reviewAt: "later",
    }).success).toBe(false);
  });
});
