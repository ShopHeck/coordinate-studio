// Templates as validated data. The six built-in layouts are expressed as definitions so
// the server, the in-app designer, and the storefront engine all lay out the same way,
// and merchants can tighten the constraints without code changes.
import { z } from "zod";

import {
  MIN_ENGRAVING_TEXT_MM,
  TEMPLATE_FIELD_LIMITS,
  templateLineSources,
  templateSlugs,
  templateTextFields,
  isTextOnlyLayout,
  type DesignTemplateSlug,
  type TemplateDefinition,
  type TemplateFieldRule,
  type TemplateTextField,
} from "@/lib/domain/design/layout";
import { designFontFamilies } from "@/lib/domain/typography/glyph-font";

export const MIN_TEMPLATE_TEXT_HEIGHT_MM = 0.3;
export const MAX_TEMPLATE_TEXT_HEIGHT_MM = 10;

const labelSchema = z.string().trim().min(1).max(40).regex(/^[^<>]*$/, "Labels cannot contain angle brackets.");

export const templateFieldRuleSchema = z.object({
  label: labelSchema,
  maxLength: z.number().int().min(1).max(60),
  required: z.boolean(),
  uppercase: z.boolean(),
}).strict();

const fontListSchema = z.array(z.enum(designFontFamilies)).min(1).max(designFontFamilies.length);
const textHeightSchema = z.number().finite().min(MIN_TEMPLATE_TEXT_HEIGHT_MM).max(MAX_TEMPLATE_TEXT_HEIGHT_MM);

export const templateDefinitionSchema = z.object({
  schemaVersion: z.literal(3),
  layoutKey: z.enum(templateSlugs),
  icon: z.enum(["compass", "heart"]).nullable(),
  lines: z.array(z.object({
    source: z.enum(templateLineSources),
    weight: z.number().finite().min(0.4).max(1.5),
  }).strict()).min(1).max(4),
  fields: z.object({
    primaryText: templateFieldRuleSchema.optional(),
    dateText: templateFieldRuleSchema.optional(),
    message: templateFieldRuleSchema.optional(),
  }).strict(),
  fonts: fontListSchema,
  defaultFont: z.enum(designFontFamilies),
  minTextHeightMm: textHeightSchema,
}).strict().superRefine((definition, context) => {
  const sources = definition.lines.map((line) => line.source);
  const coordinateLines = sources.filter((source) => source === "coordinates").length;
  if (isTextOnlyLayout(definition.layoutKey) ? coordinateLines !== 0 : coordinateLines !== 1) {
    context.addIssue({
      code: "custom",
      path: ["lines"],
      message: isTextOnlyLayout(definition.layoutKey)
        ? "A text-only template cannot engrave coordinates."
        : "A template needs exactly one coordinates line.",
    });
  }
  if (new Set(sources).size !== sources.length) {
    context.addIssue({ code: "custom", path: ["lines"], message: "Each line source can appear once." });
  }
  for (const field of templateTextFields) {
    const used = sources.includes(field);
    const rule = definition.fields[field];
    if (used !== Boolean(rule)) {
      context.addIssue({ code: "custom", path: ["fields", field], message: "Field rules must match the template's lines." });
    }
    if (rule && rule.maxLength > TEMPLATE_FIELD_LIMITS[field]) {
      context.addIssue({
        code: "custom",
        path: ["fields", field, "maxLength"],
        message: `At most ${TEMPLATE_FIELD_LIMITS[field]} characters.`,
      });
    }
  }
  if (new Set(definition.fonts).size !== definition.fonts.length) {
    context.addIssue({ code: "custom", path: ["fonts"], message: "Fonts must be unique." });
  }
  if (!definition.fonts.includes(definition.defaultFont)) {
    context.addIssue({ code: "custom", path: ["defaultFont"], message: "The default font must be one of the offered fonts." });
  }
});

const defaultFieldRules: Record<TemplateTextField, TemplateFieldRule> = {
  primaryText: { label: "Names or initials", maxLength: TEMPLATE_FIELD_LIMITS.primaryText, required: true, uppercase: false },
  dateText: { label: "Date", maxLength: TEMPLATE_FIELD_LIMITS.dateText, required: true, uppercase: false },
  message: { label: "Short message", maxLength: TEMPLATE_FIELD_LIMITS.message, required: true, uppercase: false },
};

const builtinLines: Record<DesignTemplateSlug, Pick<TemplateDefinition, "icon" | "lines">> = {
  "minimal-coordinates": { icon: null, lines: [{ source: "coordinates", weight: 1 }] },
  "coordinates-with-date": { icon: null, lines: [{ source: "dateText", weight: 1 }, { source: "coordinates", weight: 0.8 }] },
  "coordinates-with-names": { icon: null, lines: [{ source: "primaryText", weight: 1 }, { source: "coordinates", weight: 0.7 }] },
  "compass-location": { icon: "compass", lines: [{ source: "coordinates", weight: 1 }] },
  "heart-location": { icon: "heart", lines: [{ source: "placeLabel", weight: 1 }, { source: "coordinates", weight: 0.8 }] },
  "location-and-short-message": {
    icon: null,
    lines: [{ source: "placeLabel", weight: 0.82 }, { source: "message", weight: 1 }, { source: "coordinates", weight: 0.67 }],
  },
  "names-and-date": { icon: null, lines: [{ source: "primaryText", weight: 1 }, { source: "dateText", weight: 0.7 }] },
  "short-message": { icon: null, lines: [{ source: "message", weight: 1 }] },
};

export const templateLayoutNames: Record<DesignTemplateSlug, string> = {
  "minimal-coordinates": "Coordinates only",
  "coordinates-with-date": "Date above coordinates",
  "coordinates-with-names": "Names above coordinates",
  "compass-location": "Compass mark beside coordinates",
  "heart-location": "Heart mark, place name, coordinates",
  "location-and-short-message": "Place name, message, coordinates",
  "names-and-date": "Names and date (text only, for extra areas)",
  "short-message": "Short message (text only, for extra areas)",
};

/** The built-in definition for one of the six base layouts, with the original limits. */
export function builtinTemplateDefinition(layoutKey: DesignTemplateSlug): TemplateDefinition {
  const { icon, lines } = builtinLines[layoutKey];
  const fields: TemplateDefinition["fields"] = {};
  for (const line of lines) {
    if (line.source === "primaryText" || line.source === "dateText" || line.source === "message") {
      fields[line.source] = { ...defaultFieldRules[line.source] };
    }
  }
  return {
    schemaVersion: 3,
    layoutKey,
    icon,
    lines: lines.map((line) => ({ ...line })),
    fields,
    fonts: [...designFontFamilies],
    defaultFont: "serif",
    minTextHeightMm: MIN_ENGRAVING_TEXT_MM,
  };
}

const legacyCanvasDefinitionSchema = z.object({ layoutKey: z.enum(templateSlugs) }).passthrough();

/**
 * Reads a stored `DesignTemplate.canvasDefinition`. Version 3 is used as stored;
 * starter templates seeded before definitions existed map to their built-in layout.
 * Anything else is unusable and returns null, so the template is never offered.
 */
export function resolveTemplateDefinition(canvasDefinition: unknown): TemplateDefinition | null {
  const current = templateDefinitionSchema.safeParse(canvasDefinition);
  if (current.success) return current.data;
  const legacy = legacyCanvasDefinitionSchema.safeParse(canvasDefinition);
  if (legacy.success && (legacy.data as { schemaVersion?: unknown }).schemaVersion !== 3) {
    return builtinTemplateDefinition(legacy.data.layoutKey);
  }
  return null;
}

/** True when the template engraves the location; only these fit the primary area. */
export function templateEngravesLocation(definition: TemplateDefinition) {
  return definition.lines.some((line) => line.source === "coordinates");
}

/** The text field a template collects, in line order. */
export function templateFieldKeys(definition: TemplateDefinition): TemplateTextField[] {
  return definition.lines
    .map((line) => line.source)
    .filter((source): source is TemplateTextField => (templateTextFields as readonly string[]).includes(source));
}

const descriptionSchema = z.string().trim().max(160).regex(/^[^<>]*$/, "Descriptions cannot contain angle brackets.");

export const templateConstraintsSchema = z.object({
  name: z.string().trim().min(1).max(80).regex(/^[^<>]*$/, "Names cannot contain angle brackets."),
  description: descriptionSchema.nullable(),
  fields: z.object({
    primaryText: templateFieldRuleSchema.optional(),
    dateText: templateFieldRuleSchema.optional(),
    message: templateFieldRuleSchema.optional(),
  }).strict(),
  fonts: fontListSchema,
  defaultFont: z.enum(designFontFamilies),
  minTextHeightMm: textHeightSchema,
}).strict();

export const templateCreateSchema = z.object({
  layoutKey: z.enum(templateSlugs),
  name: templateConstraintsSchema.shape.name,
  description: descriptionSchema.nullable().optional(),
}).strict();

export const templateUpdateSchema = templateConstraintsSchema.extend({
  expectedVersion: z.number().int().positive(),
}).strict();

export type TemplateConstraints = z.infer<typeof templateConstraintsSchema>;

/**
 * Applies merchant constraints to a definition. The lines and mark stay those of the
 * base layout; only the constraints change. Throws a ZodError when they do not fit.
 */
export function applyTemplateConstraints(definition: TemplateDefinition, constraints: TemplateConstraints): TemplateDefinition {
  return templateDefinitionSchema.parse({
    ...definition,
    fields: constraints.fields,
    fonts: constraints.fonts,
    defaultFont: constraints.defaultFont,
    minTextHeightMm: constraints.minTextHeightMm,
  });
}
