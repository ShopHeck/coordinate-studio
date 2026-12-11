import { z } from "zod";

export const shopifySubmissionGateIdSchema = z.enum([
  "automated_common_error_checks",
  "billing_partner_authority",
  "billing_lifecycle_matrix",
  "billable_app_event",
  "compliance_endpoint_acceptance",
  "exact_candidate_production_promotion",
  "legal_approval",
  "listing_media",
  "monitored_support_privacy_inbox",
  "production_operations_alerts",
  "protected_customer_data_approval",
  "provider_restore_deletion_replay",
  "review_product_end_to_end_replay",
  "review_store_access_instructions",
  "reviewer_screencast",
]);

export const requiredShopifySubmissionGateIds = shopifySubmissionGateIdSchema.options;

const launchHardeningGateIds = new Set([
  "billing_lifecycle_matrix",
  "legal_approval",
  "provider_restore_deletion_replay",
]);

export const shopifySubmissionGateSchema = z.object({
  id: shopifySubmissionGateIdSchema,
  phase: z.enum(["pre_submission", "review_completion", "launch_hardening"]),
  status: z.enum(["passed", "pending", "blocked"]),
  ownerExternal: z.boolean(),
  evidenceRef: z.string().trim().min(1).nullable(),
  note: z.string().trim().min(1),
}).superRefine((gate, context) => {
  if (gate.status === "passed" && !gate.evidenceRef) {
    context.addIssue({
      code: "custom",
      path: ["evidenceRef"],
      message: "Passed gates require a durable evidence reference.",
    });
  }
});

export const shopifySubmissionEvidenceSchema = z.object({
  updatedAt: z.iso.date(),
  releaseCandidate: z.object({
    stagingDeploymentId: z.string().regex(/^dpl_[A-Za-z0-9]+$/),
    stagingSourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
    productionDeploymentId: z.string().regex(/^dpl_[A-Za-z0-9]+$/).nullable(),
    productionSourceSha256: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  }),
  gates: z.array(shopifySubmissionGateSchema).min(1),
}).superRefine((manifest, context) => {
  const seen = new Set<string>();
  for (const [index, gate] of manifest.gates.entries()) {
    if (seen.has(gate.id)) {
      context.addIssue({
        code: "custom",
        path: ["gates", index, "id"],
        message: `Duplicate submission gate: ${gate.id}`,
      });
    }
    seen.add(gate.id);
  }
  for (const id of requiredShopifySubmissionGateIds) {
    if (!seen.has(id)) {
      context.addIssue({
        code: "custom",
        path: ["gates"],
        message: `Missing required submission gate: ${id}`,
      });
    }
  }

  const protectedData = manifest.gates.find(({ id }) => id === "protected_customer_data_approval");
  if (protectedData && protectedData.phase !== "review_completion") {
    context.addIssue({
      code: "custom",
      path: ["gates"],
      message: "Protected customer data approval is a review-completion gate.",
    });
  }
  if (manifest.gates.some(({ id, phase }) => (
    id !== "protected_customer_data_approval"
    && !launchHardeningGateIds.has(id)
    && phase !== "pre_submission"
  ))) {
    context.addIssue({
      code: "custom",
      path: ["gates"],
      message: "Only explicit launch-hardening gates can be deferred beyond Shopify submission.",
    });
  }
  if (manifest.gates.some(({ id, phase }) => launchHardeningGateIds.has(id) && phase !== "launch_hardening")) {
    context.addIssue({
      code: "custom",
      path: ["gates"],
      message: "Legal approval, provider restore, and the extended billing lifecycle are launch-hardening gates.",
    });
  }

  const promotion = manifest.gates.find(({ id }) => id === "exact_candidate_production_promotion");
  if (
    promotion?.status === "passed"
    && (
      !manifest.releaseCandidate.productionDeploymentId
      || !manifest.releaseCandidate.productionSourceSha256
      || manifest.releaseCandidate.productionSourceSha256 !== manifest.releaseCandidate.stagingSourceSha256
    )
  ) {
    context.addIssue({
      code: "custom",
      path: ["releaseCandidate", "productionSourceSha256"],
      message: "A passed exact-candidate promotion gate requires identical staging and production source fingerprints.",
    });
  }
});

export type ShopifySubmissionEvidence = z.infer<typeof shopifySubmissionEvidenceSchema>;

export function evaluateShopifySubmissionEvidence(input: ShopifySubmissionEvidence) {
  const manifest = shopifySubmissionEvidenceSchema.parse(input);
  const preSubmissionBlockers = manifest.gates.filter(
    (gate) => gate.phase === "pre_submission" && gate.status !== "passed",
  );
  const reviewCompletionBlockers = manifest.gates.filter(
    (gate) => gate.phase === "review_completion" && gate.status !== "passed",
  );
  const launchHardeningBlockers = manifest.gates.filter(
    (gate) => gate.phase === "launch_hardening" && gate.status !== "passed",
  );

  return {
    submissionReady: preSubmissionBlockers.length === 0,
    reviewComplete: preSubmissionBlockers.length === 0 && reviewCompletionBlockers.length === 0,
    launchReady: (
      preSubmissionBlockers.length === 0
      && reviewCompletionBlockers.length === 0
      && launchHardeningBlockers.length === 0
    ),
    preSubmissionBlockers,
    reviewCompletionBlockers,
    launchHardeningBlockers,
    passedGateCount: manifest.gates.filter((gate) => gate.status === "passed").length,
    totalGateCount: manifest.gates.length,
  };
}
