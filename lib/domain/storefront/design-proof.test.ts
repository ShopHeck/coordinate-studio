import { describe, expect, it } from "vitest";

import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";

import { buildDesignDocument } from "@/lib/domain/design/build-document";
import { snapshot } from "@/lib/domain/production/test-fixtures";
import {
  buyerDesignProofRequestSchema,
  customerProofAspectRatio,
  DESIGN_PROOF_URL_TTL_SECONDS,
  generateCustomerProofSvg,
  signDesignProofPath,
  verifyDesignProofSignature,
} from "@/lib/domain/storefront/design-proof";

const secret = "design-proof-test-secret-with-enough-entropy";
const reference = `csd_${"A".repeat(43)}`;
const now = new Date("2026-12-11T12:00:00.000Z");

function parts(path: string) {
  const url = new URL(path, "https://studio.example");
  return {
    reference: url.pathname.split("/").at(-1) ?? "",
    exp: url.searchParams.get("exp"),
    sig: url.searchParams.get("sig"),
  };
}

describe("design proof links", () => {
  it("round-trips a signed, short-lived path", () => {
    const signed = signDesignProofPath({ reference, secret, now });
    expect(signed.path.startsWith(`/api/v1/storefront/design-proofs/${reference}?exp=`)).toBe(true);
    expect(verifyDesignProofSignature({ ...parts(signed.path), secret, now })).toBe(true);
  });

  it("rejects expiry, another reference, another secret, and tampered expiry", () => {
    const signed = signDesignProofPath({ reference, secret, now });
    const p = parts(signed.path);
    const later = new Date(now.getTime() + (DESIGN_PROOF_URL_TTL_SECONDS + 1) * 1000);
    expect(verifyDesignProofSignature({ ...p, secret, now: later })).toBe(false);
    expect(verifyDesignProofSignature({ ...p, reference: `csd_${"B".repeat(43)}`, secret, now })).toBe(false);
    expect(verifyDesignProofSignature({ ...p, secret: `${secret}-other`, now })).toBe(false);
    expect(verifyDesignProofSignature({ ...p, exp: String(Number(p.exp) + 60), secret, now })).toBe(false);
    expect(verifyDesignProofSignature({ ...p, sig: null, secret, now })).toBe(false);
  });

  it("refuses links that claim to live longer than the TTL", () => {
    const signed = signDesignProofPath({ reference, secret, now, ttlSeconds: 24 * 3600 });
    expect(verifyDesignProofSignature({ ...parts(signed.path), secret, now })).toBe(false);
  });

  it("accepts only well-formed references, at most 20", () => {
    expect(buyerDesignProofRequestSchema.safeParse({ references: [reference] }).success).toBe(true);
    expect(buyerDesignProofRequestSchema.safeParse({ references: ["csd_short"] }).success).toBe(false);
    expect(buyerDesignProofRequestSchema.safeParse({ references: Array(21).fill(reference) }).success).toBe(false);
    expect(buyerDesignProofRequestSchema.safeParse({ references: [reference], tenantId: "x" }).success).toBe(false);
  });
});

describe("customer proof SVG", () => {
  const document = buildDesignDocument({
    template: builtinTemplateDefinition("heart-location"),
    personalization: { ...snapshot.personalization, primaryText: "M & H" },
    engravingArea: snapshot.engravingArea,
    formattedCoordinates: snapshot.location.formattedCoordinates,
    placeLabel: "Brooklyn",
  });

  it("renders the approved outline engraving on a neutral panel with no unsafe content", () => {
    const svg = generateCustomerProofSvg({ ...snapshot, document }, "Proof <for> \"you\"");
    expect(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\"")).toBe(true);
    expect(svg).toContain("<title>Proof &lt;for&gt; &quot;you&quot;</title>");
    expect(svg).toContain("fill=\"#f4f1ea\"");
    expect(svg).toContain("<path");
    expect(svg).not.toMatch(/<script|<text|<image|<filter|<foreignObject|href=|on[a-z]+=/i);
    // The engraving is nested once at the panel offset.
    expect(svg.match(/<svg /g)).toHaveLength(2);
  });

  it("still produces a proof for legacy live-text snapshots", () => {
    const svg = generateCustomerProofSvg(snapshot, "Legacy");
    expect(svg).toContain("<text");
    expect(svg).not.toContain("<?xml");
    expect(svg.match(/<svg /g)).toHaveLength(2);
  });

  it("reports the proof's aspect ratio matching the SVG viewBox", () => {
    const ratio = customerProofAspectRatio({ ...snapshot, document });
    const svg = generateCustomerProofSvg({ ...snapshot, document }, "Proof");
    const [, , width, height] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ");
    expect(ratio).toBe(`${width}/${height}`);
    expect(Number(width) / Number(height)).toBeGreaterThan(1);
  });

  it("returns null for snapshots that do not parse", () => {
    expect(customerProofAspectRatio(null)).toBeNull();
    expect(customerProofAspectRatio({ document: {} })).toBeNull();
  });
});
