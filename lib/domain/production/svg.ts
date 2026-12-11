import type { DesignDocument } from "@/lib/domain/design/layout";
import { renderDesignSvg } from "@/lib/domain/design/render-svg";
import { approvedDesignSnapshotSchema, type ApprovedDesignSnapshot } from "@/lib/domain/production/snapshot";
import { designFont } from "@/lib/domain/typography/fonts";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function number(value: number) {
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function textNode(element: ApprovedDesignSnapshot["document"]["elements"][number], index: number) {
  if (!element.fontSizeMm || !element.fontFamily || element.letterSpacingMm === undefined) {
    throw new Error("INVALID_PRODUCTION_TEXT_ELEMENT");
  }
  const fontFamilies = {
    serif: "Georgia,serif",
    sans: "Arial,sans-serif",
    condensed: "Arial Narrow,Arial,sans-serif",
  } as const;
  const x = element.xMm + element.widthMm / 2;
  const y = element.yMm + element.heightMm * 0.82;
  return `    <text id="element-${index + 1}" x="${number(x)}" y="${number(y)}" font-family="${fontFamilies[element.fontFamily]}" font-size="${number(element.fontSizeMm)}" letter-spacing="${number(element.letterSpacingMm)}" text-anchor="middle" fill="#000000">${escapeXml(element.content)}</text>`;
}

function iconNode(element: ApprovedDesignSnapshot["document"]["elements"][number], index: number) {
  const x = element.xMm;
  const y = element.yMm;
  const width = element.widthMm;
  const height = element.heightMm;
  if (element.content === "heart") {
    const cx = x + width / 2;
    const top = y + height * 0.18;
    const bottom = y + height * 0.88;
    const left = x + width * 0.08;
    const right = x + width * 0.92;
    const d = [
      `M ${number(cx)} ${number(bottom)}`,
      `C ${number(left)} ${number(y + height * 0.58)}, ${number(left)} ${number(top)}, ${number(cx)} ${number(y + height * 0.38)}`,
      `C ${number(right)} ${number(top)}, ${number(right)} ${number(y + height * 0.58)}, ${number(cx)} ${number(bottom)}`,
      "Z",
    ].join(" ");
    return `    <path id="element-${index + 1}" d="${d}" fill="#000000"/>`;
  }
  if (element.content === "compass") {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const radius = Math.min(width, height) * 0.45;
    return [
      `    <g id="element-${index + 1}" fill="none" stroke="#000000" stroke-width="0.18">`,
      `      <circle cx="${number(cx)}" cy="${number(cy)}" r="${number(radius)}"/>`,
      `      <path d="M ${number(cx)} ${number(cy - radius * 0.75)} L ${number(cx + radius * 0.28)} ${number(cy + radius * 0.45)} L ${number(cx)} ${number(cy + radius * 0.2)} L ${number(cx - radius * 0.28)} ${number(cy + radius * 0.45)} Z"/>`,
      "    </g>",
    ].join("\n");
  }
  throw new Error("UNSUPPORTED_PRODUCTION_ICON");
}

function dividerNode(element: ApprovedDesignSnapshot["document"]["elements"][number], index: number) {
  const y = element.yMm + element.heightMm / 2;
  return `    <line id="element-${index + 1}" x1="${number(element.xMm)}" y1="${number(y)}" x2="${number(element.xMm + element.widthMm)}" y2="${number(y)}" stroke="#000000" stroke-width="0.18"/>`;
}

export function generateProductionSvg(snapshotInput: unknown, title: string) {
  const snapshot = approvedDesignSnapshotSchema.parse(snapshotInput);
  if (snapshot.document.schemaVersion === 2) {
    // Outline documents: text is exported as vector paths from the same glyph data the
    // customer approved, so laser software never substitutes a different font.
    const fontSet = snapshot.document.fontSet;
    const body = renderDesignSvg(snapshot.document as DesignDocument, (family) => designFont(family, fontSet), {
      color: "#000000",
      title,
      physical: true,
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
  }
  // Legacy fixed-millimetre documents approved before outline typography keep their
  // original live-text export so already-approved orders are reproduced unchanged.
  const nodes = snapshot.document.elements.map((element, index) => {
    if (element.type === "text" || element.type === "coordinates") return textNode(element, index);
    if (element.type === "icon") return iconNode(element, index);
    return dividerNode(element, index);
  });
  const { widthMm, heightMm } = snapshot.engravingArea;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${number(widthMm)}mm" height="${number(heightMm)}mm" viewBox="0 0 ${number(widthMm)} ${number(heightMm)}">`,
    `  <title>${escapeXml(title.slice(0, 160))}</title>`,
    '  <g id="engraving">',
    ...nodes,
    "  </g>",
    "</svg>",
  ].join("\n");
}
