import manifest from "@/docs/launch/shopify-submission-evidence.json";
import {
  evaluateShopifySubmissionEvidence,
  type ShopifySubmissionEvidence,
} from "@/lib/domain/operations/shopify-submission";
import { releaseSourceFingerprint } from "@/scripts/release-source-fingerprint";

const strict = process.argv.includes("--strict");
const result = evaluateShopifySubmissionEvidence(manifest as ShopifySubmissionEvidence);
const source = releaseSourceFingerprint();
const sourceFingerprintMatches = (
  source.sha256 === manifest.releaseCandidate.stagingSourceSha256
  && (
    manifest.releaseCandidate.productionSourceSha256 === null
    || source.sha256 === manifest.releaseCandidate.productionSourceSha256
  )
);

console.log(JSON.stringify({
  strict,
  releaseCandidate: manifest.releaseCandidate,
  source,
  sourceFingerprintMatches,
  ...result,
}, null, 2));

if (strict && (!result.submissionReady || !sourceFingerprintMatches)) process.exitCode = 1;
