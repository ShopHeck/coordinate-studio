import { describe, expect, it } from "vitest";

import { buildDesignDocument, defaultPersonalization, templateSlugs } from "./studio";

const area = {
  id: "00000000-0000-4000-8000-000000000401",
  name: "Front",
  widthMm: 38,
  heightMm: 8,
  marginTopMm: 0.7,
  marginRightMm: 0.9,
  marginBottomMm: 0.7,
  marginLeftMm: 0.9,
};
const templateId = "00000000-0000-4000-8000-000000000501";

describe("buildDesignDocument", () => {
  it("builds all six templates inside the production safe area", () => {
    for (const templateSlug of templateSlugs) {
      const document = buildDesignDocument({
        templateSlug,
        personalization: defaultPersonalization(templateId),
        engravingArea: area,
        formattedCoordinates: "40.7128° N, 74.0060° W",
        placeLabel: "Brooklyn",
      });
      expect(document.elements.length).toBeGreaterThan(0);
      expect(document.fitsSafeArea, templateSlug).toBe(true);
    }
  });

  it("returns an actionable warning for oversized personalization", () => {
    const personalization = {
      ...defaultPersonalization(templateId),
      primaryText: "A VERY LONG SET OF NAMES THAT CANNOT FIT",
      fontScale: 1.25,
      letterSpacingMm: 0.5,
    };
    const document = buildDesignDocument({
      templateSlug: "coordinates-with-names",
      personalization,
      engravingArea: area,
      formattedCoordinates: "40.7128° N, 74.0060° W",
    });
    expect(document.fitsSafeArea).toBe(false);
    expect(document.warnings[0]?.message).toMatch(/Shorten the text or reduce its size/i);
  });

  it("is deterministic for the same approved inputs", () => {
    const input = {
      templateSlug: "minimal-coordinates" as const,
      personalization: defaultPersonalization(templateId),
      engravingArea: area,
      formattedCoordinates: "40.7128° N, 74.0060° W",
    };
    expect(buildDesignDocument(input)).toEqual(buildDesignDocument(input));
  });
});
