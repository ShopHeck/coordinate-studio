import { describe, expect, it } from "vitest";

import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";

import { buildDesignDocument } from "./build-document";
import { MIN_ENGRAVING_TEXT_MM, type DesignDocument } from "./layout";
import { defaultPersonalization, templateSlugs } from "./studio";
import { designFont } from "@/lib/domain/typography/fonts";
import { measureTextMm } from "@/lib/domain/typography/glyph-font";

function area(widthMm: number, heightMm: number, marginMm = Math.min(widthMm, heightMm) * 0.08) {
  return {
    id: "00000000-0000-4000-8000-000000000401",
    name: "Front",
    widthMm,
    heightMm,
    marginTopMm: marginMm,
    marginRightMm: marginMm,
    marginBottomMm: marginMm,
    marginLeftMm: marginMm,
  };
}
const templateId = "00000000-0000-4000-8000-000000000501";
const coordinates = "40.712800° N, 74.006000° W";

function textHeights(document: DesignDocument) {
  return document.elements.filter((element) => element.fontSizeMm).map((element) => element.heightMm);
}

describe("buildDesignDocument", () => {
  // Bar necklace, dog tag, keychain, ornament, wallet card, cutting board.
  const sizes: Array<[number, number]> = [[38, 8], [50, 28], [40, 12], [75, 75], [85, 54], [300, 200]];

  it.each(sizes)("fits every template inside a %i × %i mm safe area", (width, height) => {
    for (const templateSlug of templateSlugs) {
      const document = buildDesignDocument({
        template: builtinTemplateDefinition(templateSlug),
        personalization: defaultPersonalization(templateId),
        engravingArea: area(width, height),
        formattedCoordinates: coordinates,
        placeLabel: "Brooklyn",
      });
      expect(document.schemaVersion).toBe(2);
      expect(document.warnings, `${templateSlug} at ${width}×${height}`).toEqual([]);
      expect(document.fitsSafeArea).toBe(true);
    }
  });

  it("scales text with the engraving area instead of using fixed millimetres", () => {
    const build = (width: number, height: number) => buildDesignDocument({
      template: builtinTemplateDefinition("coordinates-with-names"),
      personalization: defaultPersonalization(templateId),
      engravingArea: area(width, height),
      formattedCoordinates: coordinates,
    });
    const pendant = Math.max(...textHeights(build(38, 8)));
    const board = Math.max(...textHeights(build(300, 200)));
    expect(board / pendant).toBeGreaterThan(5);
  });

  it("fills a meaningful share of the safe area at the standard size", () => {
    const document = buildDesignDocument({
      template: builtinTemplateDefinition("minimal-coordinates"),
      personalization: defaultPersonalization(templateId),
      engravingArea: area(300, 200, 10),
      formattedCoordinates: coordinates,
    });
    const line = document.elements[0];
    expect(line.widthMm / document.safeRect.widthMm).toBeGreaterThan(0.8);
  });

  it("measures text with the same glyph advances it renders", () => {
    const document = buildDesignDocument({
      template: builtinTemplateDefinition("coordinates-with-names"),
      personalization: { ...defaultPersonalization(templateId), primaryText: "WWWW iiii", fontFamily: "condensed" },
      engravingArea: area(50, 28),
      formattedCoordinates: coordinates,
    });
    const names = document.elements.find((element) => element.id === "names")!;
    expect(names.widthMm).toBeCloseTo(
      measureTextMm(designFont("condensed"), "WWWW iiii", names.fontSizeMm!, names.letterSpacingMm!),
      3,
    );
    expect(names.baselineMm).toBeGreaterThan(names.yMm);
    expect(names.baselineMm).toBeLessThan(names.yMm + names.heightMm);
  });

  it("returns an actionable warning when the user enlarges text past the safe area", () => {
    const document = buildDesignDocument({
      template: builtinTemplateDefinition("minimal-coordinates"),
      personalization: { ...defaultPersonalization(templateId), fontScale: 1.25, letterSpacingMm: 0.5 },
      engravingArea: area(85, 54),
      formattedCoordinates: coordinates,
    });
    expect(document.fitsSafeArea).toBe(false);
    expect(document.warnings.map((warning) => warning.code)).toContain("OUTSIDE_SAFE_AREA");
    expect(document.warnings.find((warning) => warning.code === "OUTSIDE_SAFE_AREA")?.message)
      .toMatch(/Shorten the text or reduce its size/i);
  });

  it("blocks text that would be too small to engrave legibly", () => {
    const document = buildDesignDocument({
      template: builtinTemplateDefinition("location-and-short-message"),
      personalization: { ...defaultPersonalization(templateId), message: "Where our whole story began, long ago" },
      engravingArea: area(12, 3, 0.3),
      formattedCoordinates: coordinates,
      placeLabel: "Brooklyn Botanic Garden",
    });
    expect(document.fitsSafeArea).toBe(false);
    const warning = document.warnings.find((item) => item.code === "TEXT_TOO_SMALL");
    expect(warning?.message).toMatch(/too small to engrave/);
    expect(MIN_ENGRAVING_TEXT_MM).toBeGreaterThan(0);
  });

  it("blocks characters the engraving font cannot cut", () => {
    const document = buildDesignDocument({
      template: builtinTemplateDefinition("coordinates-with-names"),
      personalization: { ...defaultPersonalization(templateId), primaryText: "M ♥ A 🙂" },
      engravingArea: area(50, 28),
      formattedCoordinates: coordinates,
    });
    expect(document.fitsSafeArea).toBe(false);
    expect(document.warnings).toContainEqual(expect.objectContaining({
      code: "UNSUPPORTED_CHARACTERS",
      elementId: "names",
    }));
  });

  it("substitutes primes in faces without them instead of rejecting DMS coordinates", () => {
    const document = buildDesignDocument({
      template: builtinTemplateDefinition("minimal-coordinates"),
      personalization: { ...defaultPersonalization(templateId), fontFamily: "sans" },
      engravingArea: area(50, 12),
      formattedCoordinates: "40° 42′ 46.08″ N, 74° 0′ 21.60″ W",
    });
    expect(document.warnings).toEqual([]);
  });

  it("keeps the icon beside the text and inside the area at pendant scale", () => {
    for (const templateSlug of ["compass-location", "heart-location"] as const) {
      const document = buildDesignDocument({
        template: builtinTemplateDefinition(templateSlug),
        personalization: defaultPersonalization(templateId),
        engravingArea: area(25, 12),
        formattedCoordinates: coordinates,
        placeLabel: "Paris",
      });
      const icon = document.elements.find((element) => element.type === "icon")!;
      const firstText = document.elements.find((element) => element.type !== "icon")!;
      expect(icon.xMm + icon.widthMm).toBeLessThan(firstText.xMm + 0.001);
      expect(document.fitsSafeArea, templateSlug).toBe(true);
    }
  });

  it("is deterministic for the same approved inputs", () => {
    const input = {
      template: builtinTemplateDefinition("minimal-coordinates"),
      personalization: defaultPersonalization(templateId),
      engravingArea: area(38, 8),
      formattedCoordinates: coordinates,
    };
    expect(buildDesignDocument(input)).toEqual(buildDesignDocument(input));
  });
});
