// Size-relative engraving layout. Every template is laid out against the merchant's
// calibrated safe area instead of fixed millimetre offsets, so the same template fits a
// 25 mm pendant and a 300 mm cutting board. This module has no runtime dependencies and
// is bundled into the storefront engine as well as used on the server.

import type { CatalogEngravingArea } from "@/lib/domain/catalog/types";
import {
  DESIGN_FONT_SET,
  advanceEm,
  characterCount,
  lineMetricsEm,
  measureTextMm,
  unsupportedCharacters,
  type DesignFontFamily,
  type GlyphFontData,
} from "@/lib/domain/typography/glyph-font";

export const templateSlugs = [
  "minimal-coordinates",
  "coordinates-with-date",
  "coordinates-with-names",
  "compass-location",
  "heart-location",
  "location-and-short-message",
] as const;

export type DesignTemplateSlug = (typeof templateSlugs)[number];

/** The personalization field each template collects beyond the location itself. */
export const templateTextField: Partial<Record<DesignTemplateSlug, "primaryText" | "dateText" | "message">> = {
  "coordinates-with-date": "dateText",
  "coordinates-with-names": "primaryText",
  "location-and-short-message": "message",
};

/** Smallest cap-to-descender text height that engraves legibly on typical lasers. */
export const MIN_ENGRAVING_TEXT_MM = 0.6;

/** Share of the safe area that text fills at the standard (1.0) size. */
const FILL_HEIGHT = 0.78;
const FILL_WIDTH = 0.86;
const LINE_GAP_EM = 0.3;
const ICON_GAP_EM = 0.45;
const MAX_ICON_EM = 1.6;

export type LayoutPersonalization = {
  templateId: string;
  primaryText: string;
  secondaryText: string;
  dateText: string;
  message: string;
  fontFamily: DesignFontFamily;
  alignment: "left" | "center" | "right";
  fontScale: number;
  letterSpacingMm: number;
};

export type DesignDocumentElement = {
  id: string;
  type: "text" | "coordinates" | "icon" | "divider";
  role: string;
  content: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  fontSizeMm?: number;
  fontFamily?: DesignFontFamily;
  alignment?: LayoutPersonalization["alignment"];
  letterSpacingMm?: number;
  baselineMm?: number;
};

export type DesignWarning = {
  code: "OUTSIDE_SAFE_AREA" | "MISSING_PERSONALIZATION" | "UNSUPPORTED_CHARACTERS" | "TEXT_TOO_SMALL";
  elementId?: string;
  message: string;
};

export type DesignDocument = {
  /** 1: legacy fixed-millimetre layout rendered as live text. 2: outline layout. */
  schemaVersion: 1 | 2;
  fontSet?: string;
  engravingArea: CatalogEngravingArea;
  safeRect: { xMm: number; yMm: number; widthMm: number; heightMm: number };
  elements: DesignDocumentElement[];
  warnings: DesignWarning[];
  fitsSafeArea: boolean;
};

type LineSpec = { id: string; role: string; content: string; weight: number; type: "text" | "coordinates" };
type TemplateSpec = { icon?: "compass" | "heart"; lines: LineSpec[]; missing: string[] };

function templateSpec(input: {
  templateSlug: DesignTemplateSlug;
  personalization: LayoutPersonalization;
  formattedCoordinates: string;
  placeLabel?: string | null;
}): TemplateSpec {
  const { personalization: p, formattedCoordinates } = input;
  const place = input.placeLabel?.trim() || "Selected place";
  const coordinates = (weight: number): LineSpec => ({ id: "coordinates", role: "Coordinates", content: formattedCoordinates, weight, type: "coordinates" });
  const text = (id: string, role: string, content: string, weight: number): LineSpec => ({ id, role, content, weight, type: "text" });
  switch (input.templateSlug) {
    case "minimal-coordinates":
      return { lines: [coordinates(1)], missing: [] };
    case "coordinates-with-date":
      return {
        lines: [text("date", "Date", p.dateText || "Add a date", 1), coordinates(0.8)],
        missing: p.dateText ? [] : ["Add a date before approval."],
      };
    case "coordinates-with-names":
      return {
        lines: [text("names", "Names", p.primaryText || "Add names", 1), coordinates(0.7)],
        missing: p.primaryText ? [] : ["Add names or initials before approval."],
      };
    case "compass-location":
      return { icon: "compass", lines: [coordinates(1)], missing: [] };
    case "heart-location":
      return { icon: "heart", lines: [text("place", "Place", place, 1), coordinates(0.8)], missing: [] };
    case "location-and-short-message":
      return {
        lines: [text("place", "Place", place, 0.82), text("message", "Message", p.message || "Add a message", 1), coordinates(0.67)],
        missing: p.message ? [] : ["Add a short message before approval."],
      };
  }
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;

function outside(element: DesignDocumentElement, safeRect: DesignDocument["safeRect"]) {
  const epsilon = 0.001;
  return element.xMm < safeRect.xMm - epsilon
    || element.yMm < safeRect.yMm - epsilon
    || element.xMm + element.widthMm > safeRect.xMm + safeRect.widthMm + epsilon
    || element.yMm + element.heightMm > safeRect.yMm + safeRect.heightMm + epsilon;
}

export function layoutDesignDocument(input: {
  templateSlug: DesignTemplateSlug;
  personalization: LayoutPersonalization;
  engravingArea: CatalogEngravingArea;
  formattedCoordinates: string;
  placeLabel?: string | null;
  font: GlyphFontData;
}): DesignDocument {
  const { engravingArea: area, personalization: p, font } = input;
  const safeRect = {
    xMm: area.marginLeftMm,
    yMm: area.marginTopMm,
    widthMm: area.widthMm - area.marginLeftMm - area.marginRightMm,
    heightMm: area.heightMm - area.marginTopMm - area.marginBottomMm,
  };
  const spec = templateSpec(input);
  const metrics = lineMetricsEm(font);
  const lineCount = spec.lines.length;

  // Every dimension below is linear in the base em size `u` (mm), except absolute
  // letter spacing, so the largest fitting `u` is solved directly rather than iterated.
  const blockHeightEm = spec.lines.reduce((sum, line) => sum + line.weight * metrics.height, 0)
    + LINE_GAP_EM * (lineCount - 1);
  const iconEm = spec.icon ? Math.min(blockHeightEm, MAX_ICON_EM) : 0;
  const iconSpanEm = spec.icon ? iconEm + ICON_GAP_EM : 0;
  const groupHeightEm = Math.max(blockHeightEm, iconEm);
  const lineAdvances = spec.lines.map((line) => advanceEm(font, line.content));

  let base = (safeRect.heightMm * FILL_HEIGHT) / groupHeightEm;
  spec.lines.forEach((line, index) => {
    const spacing = Math.max(0, characterCount(line.content) - 1) * p.letterSpacingMm;
    const widthEm = iconSpanEm + line.weight * lineAdvances[index];
    if (widthEm > 0) base = Math.min(base, (safeRect.widthMm * FILL_WIDTH - spacing) / widthEm);
  });
  base = Math.max(base, 0.01) * p.fontScale;

  const lineWidths = spec.lines.map((line) => measureTextMm(font, line.content, line.weight * base, p.letterSpacingMm));
  const blockWidth = Math.max(...lineWidths);
  const groupWidth = iconSpanEm * base + blockWidth;
  const groupHeight = groupHeightEm * base;
  const groupX = p.alignment === "left"
    ? safeRect.xMm
    : p.alignment === "right"
      ? safeRect.xMm + safeRect.widthMm - groupWidth
      : safeRect.xMm + (safeRect.widthMm - groupWidth) / 2;
  const groupY = safeRect.yMm + (safeRect.heightMm - groupHeight) / 2;

  const elements: DesignDocumentElement[] = [];
  if (spec.icon) {
    const size = iconEm * base;
    elements.push({
      id: spec.icon,
      type: "icon",
      role: spec.icon === "heart" ? "Heart" : "Compass",
      content: spec.icon,
      xMm: round(groupX),
      yMm: round(groupY + (groupHeight - size) / 2),
      widthMm: round(size),
      heightMm: round(size),
    });
  }

  const blockX = groupX + iconSpanEm * base;
  let lineTop = groupY + (groupHeight - blockHeightEm * base) / 2;
  spec.lines.forEach((line, index) => {
    const fontSizeMm = line.weight * base;
    const width = lineWidths[index];
    const x = p.alignment === "left"
      ? blockX
      : p.alignment === "right"
        ? blockX + blockWidth - width
        : blockX + (blockWidth - width) / 2;
    elements.push({
      id: line.id,
      type: line.type,
      role: line.role,
      content: line.content,
      xMm: round(x),
      yMm: round(lineTop),
      widthMm: round(width),
      heightMm: round(fontSizeMm * metrics.height),
      fontSizeMm: round(fontSizeMm),
      fontFamily: p.fontFamily,
      alignment: p.alignment,
      letterSpacingMm: p.letterSpacingMm,
      baselineMm: round(lineTop + fontSizeMm * metrics.ascender),
    });
    lineTop += fontSizeMm * metrics.height + LINE_GAP_EM * base;
  });

  const warnings: DesignWarning[] = spec.missing.map((message) => ({ code: "MISSING_PERSONALIZATION", message }));
  for (const line of spec.lines) {
    const missing = unsupportedCharacters(font, line.content);
    if (missing.length) {
      warnings.push({
        code: "UNSUPPORTED_CHARACTERS",
        elementId: line.id,
        message: `${line.role} contains characters this engraving font cannot cut: ${missing.join(" ")}`.slice(0, 240),
      });
    }
  }
  const smallest = Math.min(...spec.lines.map((line) => line.weight * base * metrics.height));
  if (smallest < MIN_ENGRAVING_TEXT_MM) {
    warnings.push({
      code: "TEXT_TOO_SMALL",
      message: `Text would be ${smallest.toFixed(2)} mm tall, too small to engrave clearly. Shorten it or choose a layout with fewer lines.`,
    });
  }
  for (const element of elements) {
    if (outside(element, safeRect)) {
      warnings.push({
        code: "OUTSIDE_SAFE_AREA",
        elementId: element.id,
        message: `${element.role} exceeds the safe area. Shorten the text or reduce its size.`,
      });
    }
  }

  return {
    schemaVersion: 2,
    fontSet: DESIGN_FONT_SET,
    engravingArea: area,
    safeRect,
    elements,
    warnings,
    fitsSafeArea: warnings.length === 0,
  };
}
