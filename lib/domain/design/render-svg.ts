// Allowlist-built SVG for outline (schema version 2) design documents. The storefront
// preview, the hosted designer, and the production export all call this function, so the
// geometry a customer approves is the geometry that is engraved. Output contains only
// svg/title/g/rect/path/circle/line elements with numeric geometry and fixed colours:
// no scripts, remote references, filters, event handlers, or user-authored markup.

import type { DesignDocument, DesignDocumentElement } from "@/lib/domain/design/layout";
import {
  formatMm,
  textOutlinePath,
  type GlyphFontData,
  type GlyphFontProvider,
} from "@/lib/domain/typography/glyph-font";

const n = formatMm;

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&apos;");
}

function heartPath(element: DesignDocumentElement) {
  const { xMm: x, yMm: y, widthMm: width, heightMm: height } = element;
  const cx = x + width / 2;
  const top = y + height * 0.18;
  const bottom = y + height * 0.88;
  const left = x + width * 0.08;
  const right = x + width * 0.92;
  return `M${n(cx)} ${n(bottom)}C${n(left)} ${n(y + height * 0.58)} ${n(left)} ${n(top)} ${n(cx)} ${n(y + height * 0.38)}C${n(right)} ${n(top)} ${n(right)} ${n(y + height * 0.58)} ${n(cx)} ${n(bottom)}Z`;
}

function iconNode(element: DesignDocumentElement, id: string, color: string) {
  if (element.content === "heart") return `<path id="${id}" d="${heartPath(element)}" fill="${color}"/>`;
  if (element.content === "compass") {
    const cx = element.xMm + element.widthMm / 2;
    const cy = element.yMm + element.heightMm / 2;
    const radius = Math.min(element.widthMm, element.heightMm) * 0.45;
    const stroke = Math.max(0.12, radius * 0.16);
    const needle = `M${n(cx)} ${n(cy - radius * 0.75)}L${n(cx + radius * 0.28)} ${n(cy + radius * 0.45)}L${n(cx)} ${n(cy + radius * 0.2)}L${n(cx - radius * 0.28)} ${n(cy + radius * 0.45)}Z`;
    return `<g id="${id}" fill="none" stroke="${color}" stroke-width="${n(stroke)}"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(radius)}"/><path d="${needle}"/></g>`;
  }
  throw new Error("UNSUPPORTED_DESIGN_ICON");
}

function textNode(element: DesignDocumentElement, id: string, color: string, fonts: GlyphFontProvider) {
  if (!element.fontSizeMm || !element.fontFamily || element.letterSpacingMm === undefined || element.baselineMm === undefined) {
    throw new Error("INVALID_DESIGN_TEXT_ELEMENT");
  }
  const font: GlyphFontData = fonts(element.fontFamily);
  const d = textOutlinePath({
    font,
    text: element.content,
    xMm: element.xMm,
    baselineMm: element.baselineMm,
    fontSizeMm: element.fontSizeMm,
    letterSpacingMm: element.letterSpacingMm,
  });
  return d ? `<path id="${id}" d="${d}" fill="${color}"/>` : "";
}

const colorPattern = /^#[0-9a-f]{6}$/i;

/**
 * The engraving nodes of one document, without the surrounding <svg>. Used to place
 * several engraving areas in one production file; `idPrefix` keeps ids unique.
 */
export function renderDesignNodes(document: DesignDocument, fonts: GlyphFontProvider, color = "#000000", idPrefix = "") {
  if (document.schemaVersion !== 2) throw new Error("UNSUPPORTED_DESIGN_DOCUMENT_VERSION");
  if (!colorPattern.test(color)) throw new Error("INVALID_DESIGN_COLOR");
  if (!/^[a-z0-9-]*$/.test(idPrefix)) throw new Error("INVALID_DESIGN_ID_PREFIX");
  return document.elements.map((element, index) => {
    const id = `${idPrefix}element-${index + 1}`;
    if (element.type === "icon") return iconNode(element, id, color);
    if (element.type === "divider") {
      const y = element.yMm + element.heightMm / 2;
      return `<line id="${id}" x1="${n(element.xMm)}" y1="${n(y)}" x2="${n(element.xMm + element.widthMm)}" y2="${n(y)}" stroke="${color}" stroke-width="0.18"/>`;
    }
    return textNode(element, id, color, fonts);
  }).filter(Boolean).join("");
}

export function renderDesignSvg(document: DesignDocument, fonts: GlyphFontProvider, options: {
  color?: string;
  title?: string;
  /** Physical millimetre width/height for production files; otherwise 100% for previews. */
  physical?: boolean;
  showSafeArea?: boolean;
} = {}) {
  if (document.schemaVersion !== 2) throw new Error("UNSUPPORTED_DESIGN_DOCUMENT_VERSION");
  const color = options.color ?? "#000000";
  if (!colorPattern.test(color)) throw new Error("INVALID_DESIGN_COLOR");
  const { widthMm, heightMm } = document.engravingArea;
  const size = options.physical
    ? `width="${n(widthMm)}mm" height="${n(heightMm)}mm"`
    : "width=\"100%\" height=\"100%\"";
  const nodes = renderDesignNodes(document, fonts, color);
  const safe = document.safeRect;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${n(widthMm)} ${n(heightMm)}">`,
    options.title ? `<title>${escapeXml(options.title.slice(0, 160))}</title>` : "",
    options.showSafeArea
      ? `<rect x="${n(safe.xMm)}" y="${n(safe.yMm)}" width="${n(safe.widthMm)}" height="${n(safe.heightMm)}" fill="none" stroke="#bda06b" stroke-width="${n(Math.max(widthMm, heightMm) / 400)}" stroke-dasharray="${n(Math.max(widthMm, heightMm) / 80)}"/>`
      : "",
    `<g id="engraving">${nodes}</g>`,
    "</svg>",
  ].join("");
}
