import { describe, expect, it } from "vitest";

import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";

import { areaValue, isEmptyValue, type StorefrontArea } from "./areas";

const area: StorefrontArea = {
  engravingArea: {
    id: "7c6f1f55-3a59-4c39-9a69-0a6f1d2f9b10",
    name: "Back",
    widthMm: 30,
    heightMm: 12,
    marginTopMm: 1,
    marginRightMm: 1,
    marginBottomMm: 1,
    marginLeftMm: 1,
  },
  required: false,
  template: { id: "4d0c2a8e-1c39-4bb0-8f3c-5a8d8ee0c201", name: "Names and Date", definition: builtinTemplateDefinition("names-and-date") },
};

describe("storefront additional areas", () => {
  it("sends only the fields the area's template collects, trimmed", () => {
    const fields: Record<string, string> = { primaryText: "  M + A ", dateText: "12.10.2022", message: "ignored" };
    expect(areaValue(area, (field) => fields[field], "sans")).toEqual({
      areaId: area.engravingArea.id,
      primaryText: "M + A",
      dateText: "12.10.2022",
      message: "",
      fontFamily: "sans",
    });
  });

  it("falls back to the template's default font when the choice is not offered", () => {
    const limited = { ...area, template: { ...area.template, definition: { ...area.template.definition, fonts: ["serif" as const], defaultFont: "serif" as const } } };
    expect(areaValue(limited, () => "x", "condensed").fontFamily).toBe("serif");
    expect(areaValue(limited, () => "x").fontFamily).toBe("serif");
  });

  it("treats whitespace-only entries as an empty, skippable area", () => {
    expect(isEmptyValue(areaValue(area, () => "   "))).toBe(true);
    expect(isEmptyValue(areaValue(area, (field) => (field === "dateText" ? "2022" : "")))).toBe(false);
  });
});
