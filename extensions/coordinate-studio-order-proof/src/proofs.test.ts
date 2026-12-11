import { describe, expect, it, vi } from "vitest";

import { acceptedProofs, APP_ORIGINS, appOriginForToken, designReferences, fetchProofs, proofAspectRatio } from "./proofs.js";

const reference = `csd_${"a".repeat(43)}`;
const productionClient = "2867a168ba62939b1a9bcafd79b5b442";

function tokenFor(claims: Record<string, unknown>) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.signature`;
}

describe("order proof extension helpers", () => {
  it("collects unique well-formed design references from line attributes only", () => {
    expect(designReferences([
      { attributes: [{ key: "_coordinate_studio_design", value: reference }, { key: "Engraving", value: "hi" }] },
      { attributes: [{ key: "_coordinate_studio_design", value: ` ${reference} ` }] },
      { attributes: [{ key: "_coordinate_studio_design", value: "csd_short" }] },
      { attributes: [{ key: "_other", value: `csd_${"b".repeat(43)}` }] },
      {},
    ])).toEqual([reference]);
  });

  it("maps the token audience to that app's backend and nothing else", () => {
    expect(appOriginForToken(tokenFor({ aud: productionClient }))).toBe(APP_ORIGINS[productionClient]);
    expect(appOriginForToken(tokenFor({ aud: ["unknown", productionClient] }))).toBe(APP_ORIGINS[productionClient]);
    expect(appOriginForToken(tokenFor({ aud: "someone-else" }))).toBeNull();
    expect(appOriginForToken(tokenFor({ aud: "__proto__" }))).toBeNull();
    expect(appOriginForToken("not-a-token")).toBeNull();
  });

  it("accepts only proof URLs on our own proof route", () => {
    const origin = APP_ORIGINS[productionClient];
    expect(acceptedProofs(origin, { data: { proofs: [
      { reference, url: `${origin}/api/v1/storefront/design-proofs/${reference}?exp=1&sig=x`, altText: "Proof" },
      { reference, url: `https://evil.example/api/v1/storefront/design-proofs/${reference}` },
      { reference: "bad", url: `${origin}/api/v1/storefront/design-proofs/bad` },
    ] } })).toHaveLength(1);
    expect(acceptedProofs(origin, null)).toEqual([]);
  });

  it("sends the bearer token and references, and skips unknown apps", async () => {
    const origin = APP_ORIGINS[productionClient];
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: { proofs: [
      { reference, url: `${origin}/api/v1/storefront/design-proofs/${reference}?exp=1&sig=x` },
    ] } })));
    const token = tokenFor({ aud: productionClient });
    const proofs = await fetchProofs({ token, references: [reference], fetchImpl });
    expect(proofs).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledWith(`${origin}/api/v1/shopify/buyer/design-proofs`, expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ Authorization: `Bearer ${token}` }),
      body: JSON.stringify({ references: [reference] }),
    }));
    const unused = vi.fn();
    expect(await fetchProofs({ token: tokenFor({ aud: "x" }), references: [reference], fetchImpl: unused })).toEqual([]);
    expect(unused).not.toHaveBeenCalled();
  });
});

describe("proofAspectRatio", () => {
  it("keeps plain a/b ratios in range", () => {
    expect(proofAspectRatio("44.8/19.8")).toBe("44.8/19.8");
    expect(proofAspectRatio("1/1")).toBe("1/1");
  });

  it("falls back for missing, malformed, or extreme values", () => {
    for (const value of [undefined, null, 2.4, "", "16:9", "1/0", "0/1", "100/1", "1/100", "1/2; x", "calc(1)/2"]) {
      expect(proofAspectRatio(value)).toBe("5/2");
    }
  });
});
