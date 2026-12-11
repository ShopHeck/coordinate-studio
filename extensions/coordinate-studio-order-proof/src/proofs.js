// Pure helpers shared by the Thank-you and Order status targets. Kept free of
// the `shopify` global so they can be unit tested.

export const DESIGN_PROPERTY = "_coordinate_studio_design";
const referencePattern = /^csd_[A-Za-z0-9_-]{32,72}$/;

/**
 * One extension codebase is deployed to two Shopify apps (staging and
 * production). The session token's `aud` is the app's public client ID, which
 * selects that app's backend. Unknown apps render nothing.
 */
export const APP_ORIGINS = {
  "2867a168ba62939b1a9bcafd79b5b442": "https://studio.ourcoordinates.com",
  "03e1c500613fa8a5f61e16512ef2345e": "https://staging-studio.ourcoordinates.com",
};

/** @param {ReadonlyArray<{attributes?: ReadonlyArray<{key: string, value?: string | null}>}>} lines */
export function designReferences(lines) {
  const references = [];
  for (const line of lines ?? []) {
    for (const attribute of line.attributes ?? []) {
      if (attribute.key !== DESIGN_PROPERTY) continue;
      const value = typeof attribute.value === "string" ? attribute.value.trim() : "";
      if (referencePattern.test(value) && !references.includes(value)) references.push(value);
    }
  }
  return references.slice(0, 20);
}

/** Reads the (already Shopify-signed) token's audience; verification happens server-side. */
export function appOriginForToken(token) {
  const payload = typeof token === "string" ? token.split(".")[1] : undefined;
  if (!payload || !/^[A-Za-z0-9_-]+$/.test(payload)) return null;
  try {
    const normalized = payload.replaceAll("-", "+").replaceAll("_", "/");
    const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    for (const audience of audiences) {
      if (typeof audience === "string" && Object.hasOwn(APP_ORIGINS, audience)) return APP_ORIGINS[audience];
    }
  } catch {
    return null;
  }
  return null;
}

/** Keeps only well-formed proofs from our own origin. */
export function acceptedProofs(origin, body) {
  const proofs = body && body.data && Array.isArray(body.data.proofs) ? body.data.proofs : [];
  return proofs.filter((proof) => (
    proof
    && typeof proof.url === "string"
    && proof.url.startsWith(`${origin}/api/v1/storefront/design-proofs/`)
    && typeof proof.reference === "string"
    && referencePattern.test(proof.reference)
  )).map((proof) => ({
    reference: proof.reference,
    url: proof.url,
    altText: typeof proof.altText === "string" ? proof.altText.slice(0, 200) : "Approved engraving proof",
    aspectRatio: proofAspectRatio(proof.aspectRatio),
  }));
}

export async function fetchProofs({ token, references, fetchImpl }) {
  const origin = appOriginForToken(token);
  if (!origin || references.length === 0) return [];
  const response = await fetchImpl(`${origin}/api/v1/shopify/buyer/design-proofs`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ references }),
  });
  if (!response.ok) throw new Error(`PROOF_REQUEST_FAILED_${response.status}`);
  return acceptedProofs(origin, await response.json());
}

const DEFAULT_PROOF_ASPECT_RATIO = "5/2";

/**
 * `s-image` defaults to 1/1 and letterboxes wide proofs, so pass the proof's
 * own ratio. Only plain `a/b` ratios between 1:4 and 8:1 are accepted.
 */
export function proofAspectRatio(value) {
  const match = /^(\d{1,4}(?:\.\d{1,3})?)\/(\d{1,4}(?:\.\d{1,3})?)$/.exec(typeof value === "string" ? value : "");
  if (!match) return DEFAULT_PROOF_ASPECT_RATIO;
  const ratio = Number(match[1]) / Number(match[2]);
  return Number.isFinite(ratio) && ratio >= 0.25 && ratio <= 8 ? value : DEFAULT_PROOF_ASPECT_RATIO;
}
