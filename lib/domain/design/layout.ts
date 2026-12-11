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
  "names-and-date",
  "short-message",
] as const;

export type DesignTemplateSlug = (typeof templateSlugs)[number];

/**
 * Text-only layouts carry no coordinates. They are for additional engraving areas
 * (the back of a pendant, the inside of a ring); the primary area always engraves
 * the location.
 */
export const textOnlyTemplateSlugs: readonly DesignTemplateSlug[] = ["names-and-date", "short-message"];

export function isTextOnlyLayout(layoutKey: DesignTemplateSlug) {
  return textOnlyTemplateSlugs.includes(layoutKey);
}

/** Where each engraved line takes its content from. */
export const templateLineSources = ["coordinates", "placeLabel", "primaryText", "dateText", "message"] as const;
export type TemplateLineSource = (typeof templateLineSources)[number];

/** Shopper-entered fields a template can collect beyond the location itself. */
export const templateTextFields = ["primaryText", "dateText", "message"] as const;
export type TemplateTextField = (typeof templateTextFields)[number];

/** Hard upper bounds per field; merchants can only tighten them. */
export const TEMPLATE_FIELD_LIMITS: Record<TemplateTextField, number> = { primaryText: 40, dateText: 30, message: 60 };

export type TemplateFieldRule = { label: string; maxLength: number; required: boolean; uppercase: boolean };

/**
 * A template as data: the ordered lines, an optional mark, and the merchant's
 * constraints. Validated by `templateDefinitionSchema` before it reaches this engine.
 */
export type TemplateDefinition = {
  schemaVersion: 3;
  layoutKey: DesignTemplateSlug;
  icon: "compass" | "heart" | null;
  lines: Array<{ source: TemplateLineSource; weight: number }>;
  fields: Partial<Record<TemplateTextField, TemplateFieldRule>>;
  fonts: DesignFontFamily[];
  defaultFont: DesignFontFamily;
  minTextHeightMm: number;
};

/** Default smallest cap-to-descender text height that engraves legibly on typical lasers. */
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
  code:
    | "OUTSIDE_SAFE_AREA"
    | "MISSING_PERSONALIZATION"
    | "UNSUPPORTED_CHARACTERS"
    | "TEXT_TOO_SMALL"
    | "TEXT_TOO_LONG"
    | "FONT_NOT_ALLOWED";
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
type TemplateSpec = { icon?: "compass" | "heart"; lines: LineSpec[]; warnings: DesignWarning[] };

const lineIds: Record<TemplateLineSource, string> = {
  coordinates: "coordinates",
  placeLabel: "place",
  primaryText: "names",
  dateText: "date",
  message: "message",
};

function templateSpec(input: {
  template: TemplateDefinition;
  personalization: LayoutPersonalization;
  formattedCoordinates: string;
  placeLabel?: string | null;
}): TemplateSpec {
  const { template, personalization: p, formattedCoordinates } = input;
  const lines: LineSpec[] = [];
  const warnings: DesignWarning[] = [];
  for (const line of template.lines) {
    const id = lineIds[line.source];
    if (line.source === "coordinates") {
      lines.push({ id, role: "Coordinates", content: formattedCoordinates, weight: line.weight, type: "coordinates" });
      continue;
    }
    if (line.source === "placeLabel") {
      lines.push({ id, role: "Place", content: input.placeLabel?.trim() || "Selected place", weight: line.weight, type: "text" });
      continue;
    }
    const rule = template.fields[line.source];
    if (!rule) continue;
    const raw = p[line.source].trim();
    if (!raw) {
      if (!rule.required) continue;
      warnings.push({ code: "MISSING_PERSONALIZATION", elementId: id, message: `Add ${rule.label.toLowerCase()} before approval.` });
      lines.push({ id, role: rule.label, content: `Add ${rule.label.toLowerCase()}`, weight: line.weight, type: "text" });
      continue;
    }
    if (characterCount(raw) > rule.maxLength) {
      warnings.push({ code: "TEXT_TOO_LONG", elementId: id, message: `${rule.label} is limited to ${rule.maxLength} characters.` });
    }
    lines.push({ id, role: rule.label, content: rule.uppercase ? raw.toUpperCase() : raw, weight: line.weight, type: "text" });
  }
  if (!template.fonts.includes(p.fontFamily)) {
    warnings.push({ code: "FONT_NOT_ALLOWED", message: "Choose one of the fonts offered for this design." });
  }
  return { icon: template.icon ?? undefined, lines, warnings };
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
  template: TemplateDefinition;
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
  if (spec.lines.length === 0) {
    // A text-only area with every field left empty: nothing to lay out or engrave.
    return {
      schemaVersion: 2,
      fontSet: DESIGN_FONT_SET,
      engravingArea: area,
      safeRect,
      elements: [],
      warnings: [...spec.warnings, { code: "MISSING_PERSONALIZATION", message: "Add text before approval." }],
      fitsSafeArea: false,
    };
  }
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

  const warnings: DesignWarning[] = [...spec.warnings];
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
  if (smallest < input.template.minTextHeightMm) {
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
