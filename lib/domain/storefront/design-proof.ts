import { createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { renderDesignSvg } from "@/lib/domain/design/render-svg";
import type { DesignDocument } from "@/lib/domain/design/layout";
import { approvedDesignSnapshotSchema } from "@/lib/domain/production/snapshot";
import {
  generateProductionSvg,
  multiAreaSvg,
  PRODUCTION_AREA_GAP_MM,
  snapshotEngravingAreas,
} from "@/lib/domain/production/svg";
import { designFont } from "@/lib/domain/typography/fonts";

export const designReferencePattern = /^csd_[A-Za-z0-9_-]{32,72}$/;
export const designReferenceSchema = z.string().regex(designReferencePattern);

/** Proof links are bearer URLs; keep them short-lived. */
export const DESIGN_PROOF_URL_TTL_SECONDS = 15 * 60;
export const MAX_PROOF_REFERENCES = 20;

export const buyerDesignProofRequestSchema = z.object({
  references: z.array(designReferenceSchema).min(1).max(MAX_PROOF_REFERENCES),
}).strict();

function proofSignature(reference: string, expiresAtSeconds: number, secret: string) {
  return createHmac("sha256", secret)
    .update("coordinate-studio-design-proof-v1")
    .update("\0")
    .update(reference)
    .update("\0")
    .update(String(expiresAtSeconds))
    .digest("base64url");
}

export function signDesignProofPath(input: {
  reference: string;
  secret: string;
  now?: Date;
  ttlSeconds?: number;
}) {
  designReferenceSchema.parse(input.reference);
  const nowSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const expiresAtSeconds = nowSeconds + (input.ttlSeconds ?? DESIGN_PROOF_URL_TTL_SECONDS);
  const signature = proofSignature(input.reference, expiresAtSeconds, input.secret);
  return {
    path: `/api/v1/storefront/design-proofs/${input.reference}?exp=${expiresAtSeconds}&sig=${signature}`,
    expiresAt: new Date(expiresAtSeconds * 1000),
  };
}

export function verifyDesignProofSignature(input: {
  reference: string;
  exp: string | null;
  sig: string | null;
  secret: string;
  now?: Date;
}) {
  if (!designReferencePattern.test(input.reference)) return false;
  if (!input.exp || !/^\d{1,12}$/.test(input.exp) || !input.sig || !/^[A-Za-z0-9_-]{43}$/.test(input.sig)) return false;
  const expiresAtSeconds = Number(input.exp);
  const nowSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  if (expiresAtSeconds <= nowSeconds || expiresAtSeconds > nowSeconds + DESIGN_PROOF_URL_TTL_SECONDS + 60) return false;
  const expected = Buffer.from(proofSignature(input.reference, expiresAtSeconds, input.secret));
  const provided = Buffer.from(input.sig);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

const proofBackground = "#f4f1ea";
const proofInk = "#1f2937";

function n(value: number) {
  return Number(value.toFixed(3)).toString();
}

/**
 * Customer-facing proof: the exact approved engraving (same outline glyphs as
 * production) on a neutral panel. Built only from the immutable snapshot by the
 * allowlisted renderer; no user markup, scripts, filters, or remote references.
 */
type ApprovedSnapshot = ReturnType<typeof approvedDesignSnapshotSchema.parse>;

/** Panel geometry shared by the proof SVG and the aspect ratio sent to extensions. */
function customerProofGeometry(snapshot: ApprovedSnapshot) {
  const areas = snapshotEngravingAreas(snapshot);
  let { widthMm, heightMm } = snapshot.engravingArea;
  if (areas.length > 1) {
    // Front and back side by side, in the order the shopper personalized them.
    widthMm = areas.reduce((sum, area) => sum + area.document.engravingArea.widthMm, 0)
      + PRODUCTION_AREA_GAP_MM * (areas.length - 1);
    heightMm = Math.max(...areas.map((area) => area.document.engravingArea.heightMm));
  }
  const margin = Math.max(widthMm, heightMm) * 0.06;
  return { areas, widthMm, heightMm, margin, outerWidth: widthMm + margin * 2, outerHeight: heightMm + margin * 2 };
}

/**
 * Width/height ratio of the customer proof image as an `a/b` string, so
 * extensions can size the image without letterboxing. Null if the snapshot
 * does not parse.
 */
export function customerProofAspectRatio(snapshotInput: unknown): string | null {
  const parsed = approvedDesignSnapshotSchema.safeParse(snapshotInput);
  if (!parsed.success) return null;
  const { outerWidth, outerHeight } = customerProofGeometry(parsed.data);
  if (!(outerWidth > 0 && outerHeight > 0)) return null;
  return `${n(outerWidth)}/${n(outerHeight)}`;
}

export function generateCustomerProofSvg(snapshotInput: unknown, title: string) {
  const snapshot = approvedDesignSnapshotSchema.parse(snapshotInput);
  const { areas, widthMm, heightMm, margin, outerWidth, outerHeight } = customerProofGeometry(snapshot);
  let inner: string;
  if (areas.length > 1) {
    inner = multiAreaSvg(areas, title, { color: proofInk, physical: false });
  } else if (snapshot.document.schemaVersion === 2) {
    const fontSet = snapshot.document.fontSet;
    inner = renderDesignSvg(snapshot.document as DesignDocument, (family) => designFont(family, fontSet), {
      color: proofInk,
    });
  } else {
    // Legacy live-text documents: reuse the production file as-is.
    inner = generateProductionSvg(snapshot, title).replace(/^<\?xml[^>]*\?>\s*/, "");
  }
  // Nest the engraving at the panel offset with its own millimetre viewBox.
  const nested = inner.replace(
    /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" [^>]*viewBox="([^"]+)">/,
    (_match, viewBox: string) => `<svg x="${n(margin)}" y="${n(margin)}" width="${n(widthMm)}" height="${n(heightMm)}" viewBox="${viewBox}">`,
  );
  const radius = Math.min(widthMm, heightMm) * 0.08;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(outerWidth * 12)}" height="${n(outerHeight * 12)}" viewBox="0 0 ${n(outerWidth)} ${n(outerHeight)}">`,
    `<title>${escapeXml(title.slice(0, 160))}</title>`,
    `<rect x="0" y="0" width="${n(outerWidth)}" height="${n(outerHeight)}" rx="${n(radius)}" fill="${proofBackground}"/>`,
    nested,
    "</svg>",
  ].join("");
}

function escapeXml(value: string) {
  return value.replace(/[<>&"']/g, (character) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "\"": "&quot;",
    "'": "&apos;",
  })[character] ?? character);
}
