import { describe, expect, it } from "vitest";

import { buildDesignDocument } from "./build-document";
import { templateSlugs, type TemplateDefinition } from "./layout";
import { defaultPersonalization } from "./studio";
import {
  applyTemplateConstraints,
  builtinTemplateDefinition,
  resolveTemplateDefinition,
  templateDefinitionSchema,
  templateFieldKeys,
} from "./template-definition";

const templateId = "00000000-0000-4000-8000-000000000501";
const area = {
  id: "00000000-0000-4000-8000-000000000401",
  name: "Front",
  widthMm: 50,
  heightMm: 28,
  marginTopMm: 2,
  marginRightMm: 2,
  marginBottomMm: 2,
  marginLeftMm: 2,
};
const coordinates = "40.712800° N, 74.006000° W";

function layout(template: TemplateDefinition, patch: Partial<ReturnType<typeof defaultPersonalization>> = {}) {
  return buildDesignDocument({
    template,
    personalization: { ...defaultPersonalization(templateId), ...patch },
    engravingArea: area,
    formattedCoordinates: coordinates,
    placeLabel: "Brooklyn",
  });
}

function withField(definition: TemplateDefinition, field: "primaryText" | "dateText" | "message", patch: object) {
  return applyTemplateConstraints(definition, {
    name: "Test",
    description: null,
    fields: { ...definition.fields, [field]: { ...definition.fields[field]!, ...patch } },
    fonts: definition.fonts,
    defaultFont: definition.defaultFont,
    minTextHeightMm: definition.minTextHeightMm,
  });
}

describe("template definitions", () => {
  it("expresses every built-in layout as a valid definition", () => {
    for (const key of templateSlugs) {
      const definition = builtinTemplateDefinition(key);
      expect(templateDefinitionSchema.parse(definition)).toEqual(definition);
    }
    expect(templateFieldKeys(builtinTemplateDefinition("location-and-short-message"))).toEqual(["message"]);
    expect(templateFieldKeys(builtinTemplateDefinition("heart-location"))).toEqual([]);
  });

  it("maps seeded legacy definitions to their built-in layout and rejects unknown ones", () => {
    expect(resolveTemplateDefinition({ schemaVersion: 2, widthMm: 40, heightMm: 15, layoutKey: "coordinates-with-date", slots: [] }))
      .toEqual(builtinTemplateDefinition("coordinates-with-date"));
    expect(resolveTemplateDefinition({ schemaVersion: 2, layoutKey: "spiral" })).toBeNull();
    expect(resolveTemplateDefinition({ ...builtinTemplateDefinition("minimal-coordinates"), minTextHeightMm: 99 })).toBeNull();
    expect(resolveTemplateDefinition(null)).toBeNull();
  });

  it("rejects definitions whose rules do not match their lines", () => {
    const names = builtinTemplateDefinition("coordinates-with-names");
    expect(templateDefinitionSchema.safeParse({ ...names, fields: {} }).success).toBe(false);
    expect(templateDefinitionSchema.safeParse({ ...names, lines: [{ source: "primaryText", weight: 1 }] }).success).toBe(false);
    expect(templateDefinitionSchema.safeParse({ ...names, fonts: ["sans"], defaultFont: "serif" }).success).toBe(false);
    expect(() => withField(names, "primaryText", { maxLength: 41 })).toThrow();
    expect(() => withField(names, "primaryText", { label: "<b>Names</b>" })).toThrow();
  });

  it("uses the merchant's label for the missing-field warning", () => {
    const definition = withField(builtinTemplateDefinition("coordinates-with-names"), "primaryText", { label: "Couple" });
    const document = layout(definition, { primaryText: "" });
    expect(document.fitsSafeArea).toBe(false);
    expect(document.warnings).toEqual([expect.objectContaining({ code: "MISSING_PERSONALIZATION", message: "Add couple before approval." })]);
  });

  it("drops an empty optional field instead of blocking approval", () => {
    const definition = withField(builtinTemplateDefinition("coordinates-with-names"), "primaryText", { required: false });
    const document = layout(definition, { primaryText: "" });
    expect(document.fitsSafeArea).toBe(true);
    expect(document.elements.map((element) => element.id)).toEqual(["coordinates"]);
  });

  it("enforces the merchant's character limit and uppercase rule", () => {
    const definition = withField(builtinTemplateDefinition("coordinates-with-names"), "primaryText", { maxLength: 5, uppercase: true });
    expect(layout(definition, { primaryText: "Ma + Al" }).warnings).toEqual([
      expect.objectContaining({ code: "TEXT_TOO_LONG", elementId: "names" }),
    ]);
    const ok = layout(definition, { primaryText: "m + a" });
    expect(ok.fitsSafeArea).toBe(true);
    expect(ok.elements.find((element) => element.id === "names")?.content).toBe("M + A");
  });

  it("blocks fonts the template does not offer", () => {
    const base = builtinTemplateDefinition("minimal-coordinates");
    const definition = applyTemplateConstraints(base, {
      name: "Sans only",
      description: null,
      fields: {},
      fonts: ["sans"],
      defaultFont: "sans",
      minTextHeightMm: base.minTextHeightMm,
    });
    expect(layout(definition, { fontFamily: "serif" }).warnings).toEqual([expect.objectContaining({ code: "FONT_NOT_ALLOWED" })]);
    expect(layout(definition, { fontFamily: "sans" }).fitsSafeArea).toBe(true);
  });

  it("applies the template's minimum text height", () => {
    const base = builtinTemplateDefinition("minimal-coordinates");
    const strict = applyTemplateConstraints(base, {
      name: "Deep engrave",
      description: null,
      fields: {},
      fonts: base.fonts,
      defaultFont: base.defaultFont,
      minTextHeightMm: 10,
    });
    expect(layout(base).fitsSafeArea).toBe(true);
    expect(layout(strict).warnings).toEqual([expect.objectContaining({ code: "TEXT_TOO_SMALL" })]);
  });
});
