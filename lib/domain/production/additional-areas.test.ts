import { describe, expect, it } from "vitest";

import { buildDesignDocument } from "@/lib/domain/design/build-document";
import { builtinTemplateDefinition, templateDefinitionSchema, templateEngravesLocation } from "@/lib/domain/design/template-definition";
import { storefrontCalibrationSchema } from "@/lib/domain/catalog/calibration";
import { approvedDesignSnapshotSchema } from "@/lib/domain/production/snapshot";
import { generateProductionSvg, snapshotEngravingAreas } from "@/lib/domain/production/svg";
import { snapshot } from "@/lib/domain/production/test-fixtures";
import { generateCustomerProofSvg } from "@/lib/domain/storefront/design-proof";

const front = buildDesignDocument({
  template: builtinTemplateDefinition("minimal-coordinates"),
  personalization: snapshot.personalization,
  engravingArea: snapshot.engravingArea,
  formattedCoordinates: snapshot.location.formattedCoordinates,
});

const backArea = {
  id: "7c6f1f55-3a59-4c39-9a69-0a6f1d2f9b10",
  name: "Back",
  widthMm: 30,
  heightMm: 12,
  marginTopMm: 1,
  marginRightMm: 1,
  marginBottomMm: 1,
  marginLeftMm: 1,
};
const backTemplate = builtinTemplateDefinition("names-and-date");
const backPersonalization = {
  ...snapshot.personalization,
  templateId: "4d0c2a8e-1c39-4bb0-8f3c-5a8d8ee0c201",
  primaryText: "M + A",
  dateText: "12.10.2022",
  message: "",
};
const back = buildDesignDocument({
  template: backTemplate,
  personalization: backPersonalization,
  engravingArea: backArea,
  formattedCoordinates: "",
});

const multi = {
  ...snapshot,
  document: front,
  additionalAreas: [{
    engravingArea: backArea,
    template: { id: backPersonalization.templateId, slug: "names-and-date", version: 1, definition: backTemplate },
    personalization: backPersonalization,
    document: back,
  }],
};

describe("text-only templates", () => {
  it("are valid without coordinates and never engrave the location", () => {
    for (const key of ["names-and-date", "short-message"] as const) {
      const definition = builtinTemplateDefinition(key);
      expect(templateDefinitionSchema.safeParse(definition).success).toBe(true);
      expect(templateEngravesLocation(definition)).toBe(false);
    }
    expect(templateEngravesLocation(builtinTemplateDefinition("coordinates-with-names"))).toBe(true);
  });

  it("refuse a coordinates line, and location layouts still require one", () => {
    const textOnly = builtinTemplateDefinition("short-message");
    expect(templateDefinitionSchema.safeParse({
      ...textOnly,
      lines: [...textOnly.lines, { source: "coordinates", weight: 1 }],
    }).success).toBe(false);
    const located = builtinTemplateDefinition("minimal-coordinates");
    expect(templateDefinitionSchema.safeParse({ ...located, lines: [] }).success).toBe(false);
  });

  it("lays out names and date with no coordinates element", () => {
    expect(back.fitsSafeArea).toBe(true);
    expect(back.elements.map((element) => element.id)).toEqual(["names", "date"]);
    expect(back.elements.some((element) => element.type === "coordinates")).toBe(false);
  });

  it("reports an area whose optional fields are all empty instead of laying out nothing", () => {
    const optional = builtinTemplateDefinition("short-message");
    optional.fields.message = { ...optional.fields.message!, required: false };
    const empty = buildDesignDocument({
      template: optional,
      personalization: { ...backPersonalization, primaryText: "", dateText: "", message: "" },
      engravingArea: backArea,
      formattedCoordinates: "",
    });
    expect(empty.fitsSafeArea).toBe(false);
    expect(empty.elements).toEqual([]);
    expect(empty.warnings[0].code).toBe("MISSING_PERSONALIZATION");
  });
});

describe("snapshots with additional areas", () => {
  it("accept a text-only back area", () => {
    const parsed = approvedDesignSnapshotSchema.parse(multi);
    expect(snapshotEngravingAreas(parsed).map((area) => area.name)).toEqual([snapshot.engravingArea.name, "Back"]);
  });

  it("reject coordinates, mismatched ids, duplicates, and unsafe documents in extra areas", () => {
    const extra = multi.additionalAreas[0];
    const bad = (override: Partial<typeof extra>) => approvedDesignSnapshotSchema.safeParse({
      ...multi,
      additionalAreas: [{ ...extra, ...override }],
    }).success;
    expect(bad({ document: { ...back, elements: back.elements.map((element) => ({ ...element, type: "coordinates" as const })) } })).toBe(false);
    expect(bad({ engravingArea: { ...backArea, id: "0e4b7c55-2d1f-4fb0-9a51-cf5c9bb1d8e7" } })).toBe(false);
    expect(bad({ document: { ...back, fitsSafeArea: false as unknown as true } })).toBe(false);
    expect(bad({ engravingArea: snapshot.engravingArea, document: { ...back, engravingArea: snapshot.engravingArea } })).toBe(false);
    expect(approvedDesignSnapshotSchema.safeParse({ ...multi, additionalAreas: Array(4).fill(extra) }).success).toBe(false);
  });
});

describe("multi-area production files", () => {
  const svg = generateProductionSvg(multi, "Order CS-2001");

  it("places each area as its own titled group, left to right, in physical millimetres", () => {
    // 38 mm front + 5 mm gap + 30 mm back; height is the taller area.
    expect(svg).toContain('width="73mm" height="12mm" viewBox="0 0 73 12"');
    expect(svg).toContain('<g id="area-1" transform="translate(0 0)"><title>Front</title>');
    expect(svg).toContain('<g id="area-2" transform="translate(43 0)"><title>Back</title>');
  });

  it("keeps element ids unique and the output allowlisted", () => {
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const tags = new Set([...svg.matchAll(/<([a-z]+)[\s>/]/g)].map((match) => match[1]));
    expect([...tags].every((tag) => ["svg", "title", "g", "path", "circle"].includes(tag))).toBe(true);
    expect(svg).not.toContain("<text");
    expect(svg).not.toMatch(/href=|<script|<filter|\son[a-z]+=/i);
  });

  it("escapes area names", () => {
    const named = {
      ...multi,
      additionalAreas: [{ ...multi.additionalAreas[0], engravingArea: { ...backArea, name: "Back & <inside>" }, document: { ...back, engravingArea: { ...backArea, name: "Back & <inside>" } } }],
    };
    expect(generateProductionSvg(named, "Escape")).toContain("<title>Back &amp; &lt;inside&gt;</title>");
  });

  it("leaves single-area files exactly as before", () => {
    const single = { ...snapshot, document: front };
    expect(generateProductionSvg(single, "Single")).toBe(generateProductionSvg({ ...single, additionalAreas: [] }, "Single"));
    expect(generateProductionSvg(single, "Single")).not.toContain('id="area-1"');
  });

  it("shows every area on the customer proof", () => {
    const proof = generateCustomerProofSvg(multi, "Proof");
    expect(proof).toContain('id="area-1"');
    expect(proof).toContain('id="area-2"');
    expect(proof).not.toMatch(/href=|<script|<filter|\son[a-z]+=/i);
  });
});

describe("calibration input", () => {
  const base = {
    profileId: "a3c1c3c2-8d6d-4a37-9d43-9a1a5cf3b001",
    expectedUpdatedAt: "2026-12-11T00:00:00.000Z",
    storefrontMediaAssetId: "a3c1c3c2-8d6d-4a37-9d43-9a1a5cf3b002",
    materialId: "a3c1c3c2-8d6d-4a37-9d43-9a1a5cf3b003",
    templateIds: ["a3c1c3c2-8d6d-4a37-9d43-9a1a5cf3b004"],
    engravingArea: { name: "Front", widthMm: 38, heightMm: 8, marginTopMm: 1, marginRightMm: 1, marginBottomMm: 1, marginLeftMm: 1 },
    transform: { schemaVersion: 1, imageFit: "contain", overlay: { leftPercent: 20, topPercent: 40, widthPercent: 60, heightPercent: 16, rotateDeg: 0 } },
  };
  const area = { ...backArea, id: undefined, templateId: "a3c1c3c2-8d6d-4a37-9d43-9a1a5cf3b005", required: true };
  delete (area as { id?: string }).id;

  it("defaults to no additional areas", () => {
    expect(storefrontCalibrationSchema.parse(base).additionalAreas).toEqual([]);
  });

  it("accepts up to three named areas with usable margins", () => {
    expect(storefrontCalibrationSchema.safeParse({ ...base, additionalAreas: [area] }).success).toBe(true);
    expect(storefrontCalibrationSchema.safeParse({
      ...base,
      additionalAreas: ["A", "B", "C", "D"].map((name) => ({ ...area, name })),
    }).success).toBe(false);
    expect(storefrontCalibrationSchema.safeParse({ ...base, additionalAreas: [area, { ...area, name: "back" }] }).success).toBe(false);
    expect(storefrontCalibrationSchema.safeParse({ ...base, additionalAreas: [{ ...area, marginLeftMm: 15, marginRightMm: 15 }] }).success).toBe(false);
    expect(storefrontCalibrationSchema.safeParse({ ...base, additionalAreas: [{ ...area, name: "<b>" }] }).success).toBe(false);
  });
});
