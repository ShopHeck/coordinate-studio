import { describe, expect, it } from "vitest";

import { generateProductionSvg } from "./svg";
import { buildDesignDocument } from "@/lib/domain/design/build-document";

const snapshot = {
  schemaVersion: 1,
  projectId: "00000000-0000-4000-8000-000000000001",
  projectVersion: 3,
  approvedAt: "2026-07-17T12:00:00.000Z",
  tenantId: "00000000-0000-4000-8000-000000000002",
  productVariantId: "00000000-0000-4000-8000-000000000003",
  template: {
    id: "00000000-0000-4000-8000-000000000004",
    slug: "coordinates-with-names",
    version: 1,
  },
  location: {
    latitude: 40.6694,
    longitude: -73.9624,
    coordinateFormat: "cardinal",
    formattedCoordinates: "40.669400° N, 73.962400° W",
    placeLabel: "Brooklyn Botanic Garden",
  },
  engravingArea: {
    id: "00000000-0000-4000-8000-000000000005",
    name: "Front",
    widthMm: 38,
    heightMm: 8,
    marginTopMm: 0.7,
    marginRightMm: 0.9,
    marginBottomMm: 0.7,
    marginLeftMm: 0.9,
  },
  personalization: {
    templateId: "00000000-0000-4000-8000-000000000004",
    primaryText: "M & H <3",
    secondaryText: "",
    dateText: "",
    message: "",
    fontFamily: "serif",
    alignment: "center",
    fontScale: 1,
    letterSpacingMm: 0.04,
  },
  document: {
    schemaVersion: 1,
    engravingArea: {
      id: "00000000-0000-4000-8000-000000000005",
      name: "Front",
      widthMm: 38,
      heightMm: 8,
      marginTopMm: 0.7,
      marginRightMm: 0.9,
      marginBottomMm: 0.7,
      marginLeftMm: 0.9,
    },
    safeRect: { xMm: 0.9, yMm: 0.7, widthMm: 36.2, heightMm: 6.6 },
    elements: [{
      id: "names",
      type: "text",
      role: "Names",
      content: "M & H <3",
      xMm: 15,
      yMm: 2,
      widthMm: 8,
      heightMm: 1.4,
      fontSizeMm: 1.25,
      fontFamily: "serif",
      alignment: "center",
      letterSpacingMm: 0.04,
    }],
    warnings: [],
    fitsSafeArea: true,
  },
} as const;

describe("generateProductionSvg", () => {
  it("builds physical, allowlist-only SVG from an approved snapshot", () => {
    const svg = generateProductionSvg(snapshot, "Order CS-1001");
    expect(svg).toContain('width="38mm" height="8mm"');
    expect(svg).toContain("M &amp; H &lt;3");
    expect(svg).not.toContain("<script");
    expect(svg).not.toContain("href=");
    expect(svg).not.toContain("<filter");
    expect(svg).not.toMatch(/\son[a-z]+=/i);
  });

  it("rejects unsafe or incomplete persisted geometry", () => {
    expect(() => generateProductionSvg({
      ...snapshot,
      document: { ...snapshot.document, fitsSafeArea: false },
    }, "Unsafe")).toThrow();
    expect(() => generateProductionSvg({
      ...snapshot,
      document: {
        ...snapshot.document,
        elements: [{ ...snapshot.document.elements[0], content: '<script>alert(1)</script>', fontFamily: undefined }],
      },
    }, "Incomplete")).toThrow();
  });

  it("keeps live-text export for legacy fixed-millimetre documents", () => {
    expect(generateProductionSvg(snapshot, "Legacy")).toContain("<text");
  });

  describe("outline documents", () => {
    const document = buildDesignDocument({
      templateSlug: "heart-location",
      personalization: { ...snapshot.personalization, primaryText: "M & H" },
      engravingArea: snapshot.engravingArea,
      formattedCoordinates: snapshot.location.formattedCoordinates,
      placeLabel: "<Brooklyn & \"Co\">",
    });
    const outlineSnapshot = { ...snapshot, document };

    it("exports text as vector outlines with physical dimensions", () => {
      expect(document.fitsSafeArea).toBe(true);
      const svg = generateProductionSvg(outlineSnapshot, "Order <CS-1002>");
      expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
      expect(svg).toContain('width="38mm" height="8mm" viewBox="0 0 38 8"');
      expect(svg).toContain("<title>Order &lt;CS-1002&gt;</title>");
      expect(svg).not.toContain("<text");
      expect(svg).not.toContain("Brooklyn");
      expect(svg).not.toContain("href=");
      expect(svg).not.toContain("<filter");
      expect(svg).not.toMatch(/\son[a-z]+=/i);
      const tags = new Set([...svg.matchAll(/<([a-z]+)[\s>/]/g)].map((match) => match[1]));
      expect([...tags].every((tag) => ["svg", "title", "g", "path", "circle"].includes(tag))).toBe(true);
    });

    it("keeps every outline coordinate inside the engraving area", () => {
      const svg = generateProductionSvg(outlineSnapshot, "Bounds");
      const paths = [...svg.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]).join(" ");
      const numbers = [...paths.matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
      expect(numbers.length).toBeGreaterThan(100);
      const xs = numbers.filter((_, index) => index % 2 === 0);
      const ys = numbers.filter((_, index) => index % 2 === 1);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(snapshot.engravingArea.marginLeftMm - 0.05);
      expect(Math.max(...xs)).toBeLessThanOrEqual(38 - snapshot.engravingArea.marginRightMm + 0.05);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(snapshot.engravingArea.marginTopMm - 0.05);
      expect(Math.max(...ys)).toBeLessThanOrEqual(8 - snapshot.engravingArea.marginBottomMm + 0.05);
    });

    it("rejects outline documents without a font set or baselines", () => {
      expect(() => generateProductionSvg({
        ...outlineSnapshot,
        document: { ...document, fontSet: undefined },
      }, "No font")).toThrow();
      expect(() => generateProductionSvg({
        ...outlineSnapshot,
        document: {
          ...document,
          elements: document.elements.map((element) => ({ ...element, baselineMm: undefined })),
        },
      }, "No baseline")).toThrow();
      expect(() => generateProductionSvg({
        ...outlineSnapshot,
        document: { ...document, fontSet: "unknown-fonts" },
      }, "Unknown font")).toThrow();
    });
  });
});
