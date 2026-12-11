import { z } from "zod";

import {
  templateSlugs,
  type DesignDocument,
  type DesignDocumentElement,
  type DesignTemplateSlug,
  type DesignWarning,
} from "@/lib/domain/design/layout";
import { designFontFamilies } from "@/lib/domain/typography/glyph-font";

export { templateSlugs };
export type { DesignDocument, DesignDocumentElement, DesignTemplateSlug, DesignWarning };

export const personalizationSchema = z.object({
  templateId: z.string().uuid(),
  primaryText: z.string().trim().max(40).default(""),
  secondaryText: z.string().trim().max(40).default(""),
  dateText: z.string().trim().max(30).default(""),
  message: z.string().trim().max(60).default(""),
  fontFamily: z.enum(designFontFamilies).default("serif"),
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
export type StudioCanvasState = {
  schemaVersion: 2;
  personalization: Personalization;
  document: DesignDocument;
};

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

export function isStudioCanvasState(value: unknown): value is StudioCanvasState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StudioCanvasState>;
  return candidate.schemaVersion === 2
    && personalizationSchema.safeParse(candidate.personalization).success
    && Boolean(candidate.document && typeof candidate.document === "object");
}
