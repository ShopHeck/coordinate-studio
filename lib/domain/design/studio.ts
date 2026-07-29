import { z } from "zod";

import type { CatalogEngravingArea } from "@/lib/domain/catalog/types";

export const templateSlugs = [
  "minimal-coordinates",
  "coordinates-with-date",
  "coordinates-with-names",
  "compass-location",
  "heart-location",
  "location-and-short-message",
] as const;

export const personalizationSchema = z.object({
  templateId: z.string().uuid(),
  primaryText: z.string().trim().max(40).default(""),
  secondaryText: z.string().trim().max(40).default(""),
  dateText: z.string().trim().max(30).default(""),
  message: z.string().trim().max(60).default(""),
  fontFamily: z.enum(["serif", "sans", "condensed"]).default("serif"),
  alignment: z.enum(["left", "center", "right"]).default("center"),
  fontScale: z.number().min(0.75).max(1.25).default(1),
  letterSpacingMm: z.number().min(-0.1).max(0.5).default(0.04),
});

export const updatePersonalizationSchema = personalizationSchema.extend({
  expectedVersion: z.number().int().positive(),
});

export const approvalSchema = z.object({
  expectedVersion: z.number().int().positive(),
  confirmSpelling: z.literal(true),
  confirmLocation: z.literal(true),
  confirmProduction: z.literal(true),
});

export type Personalization = z.infer<typeof personalizationSchema>;
export type DesignTemplateSlug = (typeof templateSlugs)[number];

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
  fontFamily?: Personalization["fontFamily"];
  alignment?: Personalization["alignment"];
  letterSpacingMm?: number;
};

export type DesignWarning = {
  code: "OUTSIDE_SAFE_AREA" | "MISSING_PERSONALIZATION";
  elementId?: string;
  message: string;
};

export type DesignDocument = {
  schemaVersion: 1;
  engravingArea: CatalogEngravingArea;
  safeRect: { xMm: number; yMm: number; widthMm: number; heightMm: number };
  elements: DesignDocumentElement[];
  warnings: DesignWarning[];
  fitsSafeArea: boolean;
};

export type StudioCanvasState = {
  schemaVersion: 2;
  personalization: Personalization;
  document: DesignDocument;
};

export const fontStacks: Record<Personalization["fontFamily"], string> = {
  serif: "Cormorant Garamond, Georgia, serif",
  sans: "DM Sans, Arial, sans-serif",
  condensed: "Arial Narrow, DM Sans, sans-serif",
};

function textWidth(content: string, fontSizeMm: number, letterSpacingMm: number, font: Personalization["fontFamily"]) {
  const coefficient = font === "serif" ? 0.49 : font === "condensed" ? 0.43 : 0.53;
  return content.length * fontSizeMm * coefficient + Math.max(0, content.length - 1) * letterSpacingMm;
}

function textElement(input: {
  id: string;
  role: string;
  content: string;
  centerX: number;
  centerY: number;
  fontSizeMm: number;
  personalization: Personalization;
  type?: "text" | "coordinates";
}): DesignDocumentElement {
  const widthMm = textWidth(
    input.content,
    input.fontSizeMm,
    input.personalization.letterSpacingMm,
    input.personalization.fontFamily,
  );
  const heightMm = input.fontSizeMm * 1.12;
  return {
    id: input.id,
    type: input.type ?? "text",
    role: input.role,
    content: input.content,
    xMm: input.centerX - widthMm / 2,
    yMm: input.centerY - heightMm / 2,
    widthMm,
    heightMm,
    fontSizeMm: input.fontSizeMm,
    fontFamily: input.personalization.fontFamily,
    alignment: input.personalization.alignment,
    letterSpacingMm: input.personalization.letterSpacingMm,
  };
}

function alignmentCenter(safeRect: DesignDocument["safeRect"], alignment: Personalization["alignment"]) {
  if (alignment === "left") return safeRect.xMm + safeRect.widthMm * 0.38;
  if (alignment === "right") return safeRect.xMm + safeRect.widthMm * 0.62;
  return safeRect.xMm + safeRect.widthMm / 2;
}

function outside(element: DesignDocumentElement, safeRect: DesignDocument["safeRect"]) {
  const epsilon = 0.001;
  return element.xMm < safeRect.xMm - epsilon
    || element.yMm < safeRect.yMm - epsilon
    || element.xMm + element.widthMm > safeRect.xMm + safeRect.widthMm + epsilon
    || element.yMm + element.heightMm > safeRect.yMm + safeRect.heightMm + epsilon;
}

export function defaultPersonalization(templateId: string): Personalization {
  return {
    templateId,
    primaryText: "M + A",
    secondaryText: "Always, right here",
    dateText: "OCT 12 · 2022",
    message: "Where our story began",
    fontFamily: "serif",
    alignment: "center",
    fontScale: 1,
    letterSpacingMm: 0.04,
  };
}

export function buildDesignDocument(input: {
  templateSlug: DesignTemplateSlug;
  personalization: Personalization;
  engravingArea: CatalogEngravingArea;
  formattedCoordinates: string;
  placeLabel?: string | null;
}): DesignDocument {
  const { engravingArea: area, personalization } = input;
  const safeRect = {
    xMm: area.marginLeftMm,
    yMm: area.marginTopMm,
    widthMm: area.widthMm - area.marginLeftMm - area.marginRightMm,
    heightMm: area.heightMm - area.marginTopMm - area.marginBottomMm,
  };
  const centerX = alignmentCenter(safeRect, personalization.alignment);
  const centerY = safeRect.yMm + safeRect.heightMm / 2;
  const scale = personalization.fontScale;
  const elements: DesignDocumentElement[] = [];
  const missing: DesignWarning[] = [];
  const addText = (element: Parameters<typeof textElement>[0]) => elements.push(textElement(element));

  switch (input.templateSlug) {
    case "minimal-coordinates":
      addText({ id: "coordinates", role: "Coordinates", content: input.formattedCoordinates, centerX, centerY, fontSizeMm: 1.2 * scale, personalization, type: "coordinates" });
      break;
    case "coordinates-with-date":
      if (!personalization.dateText) missing.push({ code: "MISSING_PERSONALIZATION", message: "Add a date before approval." });
      addText({ id: "date", role: "Date", content: personalization.dateText || "Add a date", centerX, centerY: centerY - 1.5, fontSizeMm: 1.05 * scale, personalization });
      addText({ id: "coordinates", role: "Coordinates", content: input.formattedCoordinates, centerX, centerY: centerY + 1.15, fontSizeMm: 0.92 * scale, personalization, type: "coordinates" });
      break;
    case "coordinates-with-names":
      if (!personalization.primaryText) missing.push({ code: "MISSING_PERSONALIZATION", message: "Add names or initials before approval." });
      addText({ id: "names", role: "Names", content: personalization.primaryText || "Add names", centerX, centerY: centerY - 1.4, fontSizeMm: 1.25 * scale, personalization });
      addText({ id: "coordinates", role: "Coordinates", content: input.formattedCoordinates, centerX, centerY: centerY + 1.2, fontSizeMm: 0.88 * scale, personalization, type: "coordinates" });
      break;
    case "compass-location": {
      const iconSize = 2.15;
      const groupCenter = centerX - 0.4;
      elements.push({ id: "compass", type: "icon", role: "Compass", content: "compass", xMm: groupCenter - 11.5, yMm: centerY - iconSize / 2, widthMm: iconSize, heightMm: iconSize });
      addText({ id: "coordinates", role: "Coordinates", content: input.formattedCoordinates, centerX: groupCenter + 1.5, centerY, fontSizeMm: 0.92 * scale, personalization, type: "coordinates" });
      break;
    }
    case "heart-location": {
      const label = input.placeLabel ?? "Selected place";
      elements.push({ id: "heart", type: "icon", role: "Heart", content: "heart", xMm: centerX - 11.8, yMm: centerY - 1.1, widthMm: 2.2, heightMm: 2.2 });
      addText({ id: "place", role: "Place", content: label, centerX: centerX + 1.2, centerY: centerY - 1.25, fontSizeMm: 1.02 * scale, personalization });
      addText({ id: "coordinates", role: "Coordinates", content: input.formattedCoordinates, centerX: centerX + 1.2, centerY: centerY + 1.05, fontSizeMm: 0.82 * scale, personalization, type: "coordinates" });
      break;
    }
    case "location-and-short-message": {
      const label = input.placeLabel ?? "Selected place";
      if (!personalization.message) missing.push({ code: "MISSING_PERSONALIZATION", message: "Add a short message before approval." });
      addText({ id: "place", role: "Place", content: label, centerX, centerY: centerY - 1.75, fontSizeMm: 0.88 * scale, personalization });
      addText({ id: "message", role: "Message", content: personalization.message || "Add a message", centerX, centerY, fontSizeMm: 1.08 * scale, personalization });
      addText({ id: "coordinates", role: "Coordinates", content: input.formattedCoordinates, centerX, centerY: centerY + 1.85, fontSizeMm: 0.72 * scale, personalization, type: "coordinates" });
      break;
    }
  }

  const overflowWarnings = elements.filter((element) => outside(element, safeRect)).map((element) => ({
    code: "OUTSIDE_SAFE_AREA" as const,
    elementId: element.id,
    message: `${element.role} exceeds the safe area. Shorten the text or reduce its size.`,
  }));
  const warnings = [...missing, ...overflowWarnings];
  return { schemaVersion: 1, engravingArea: area, safeRect, elements, warnings, fitsSafeArea: warnings.length === 0 };
}

export function isStudioCanvasState(value: unknown): value is StudioCanvasState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StudioCanvasState>;
  return candidate.schemaVersion === 2
    && personalizationSchema.safeParse(candidate.personalization).success
    && Boolean(candidate.document && typeof candidate.document === "object");
}
