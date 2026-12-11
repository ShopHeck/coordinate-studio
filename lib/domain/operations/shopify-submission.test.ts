import { describe, expect, it } from "vitest";

import manifest from "@/docs/launch/shopify-submission-evidence.json";
import {
  evaluateShopifySubmissionEvidence,
  requiredShopifySubmissionGateIds,
  shopifySubmissionEvidenceSchema,
  type ShopifySubmissionEvidence,
} from "@/lib/domain/operations/shopify-submission";

describe("Shopify submission evidence", () => {
  it("validates the durable release evidence manifest", () => {
    const parsed = shopifySubmissionEvidenceSchema.parse(manifest);
    expect(new Set(parsed.gates.map(({ id }) => id)).size).toBe(parsed.gates.length);
    expect(new Set(parsed.gates.map(({ id }) => id))).toEqual(new Set(requiredShopifySubmissionGateIds));
    expect(parsed.gates.filter(({ status }) => status === "passed").every(({ evidenceRef }) => evidenceRef)).toBe(true);
  });

  it("records every pre-submission evidence gate as complete", () => {
    const result = evaluateShopifySubmissionEvidence(manifest as ShopifySubmissionEvidence);
    expect(result.submissionReady).toBe(true);
    expect(result.preSubmissionBlockers).toEqual([]);
    expect(result.launchHardeningBlockers.map(({ id }) => id)).toEqual(expect.arrayContaining([
      "billing_lifecycle_matrix",
      "legal_approval",
      "provider_restore_deletion_replay",
    ]));
  });

  it("does not treat post-submission Shopify approval as a pre-submission blocker", () => {
    const accepted = structuredClone(manifest) as ShopifySubmissionEvidence;
    for (const gate of accepted.gates) {
      if (gate.phase === "pre_submission") {
        gate.status = "passed";
        gate.evidenceRef ||= "private-release-evidence";
      }
    }
    accepted.releaseCandidate.productionDeploymentId = "dpl_ProductionDeployment";
    accepted.releaseCandidate.productionSourceSha256 = accepted.releaseCandidate.stagingSourceSha256;
    const result = evaluateShopifySubmissionEvidence(accepted);
    expect(result.submissionReady).toBe(true);
    expect(result.reviewComplete).toBe(false);
    expect(result.launchReady).toBe(false);
    expect(result.reviewCompletionBlockers.map(({ id }) => id)).toEqual(["protected_customer_data_approval"]);
  });

  it("rejects a passed exact-candidate promotion with different source fingerprints", () => {
    const invalid = structuredClone(manifest) as ShopifySubmissionEvidence;
    const promotion = invalid.gates.find(({ id }) => id === "exact_candidate_production_promotion");
    if (!promotion) throw new Error("EXACT_CANDIDATE_GATE_MISSING");
    promotion.status = "passed";
    invalid.releaseCandidate.productionSourceSha256 = "f".repeat(64);
    expect(() => shopifySubmissionEvidenceSchema.parse(invalid)).toThrow(
      "identical staging and production source fingerprints",
    );
  });
});
