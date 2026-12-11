import { describe, expect, it } from "vitest";

import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";

import { generateProductionSvg } from "./svg";
import { buildDesignDocument } from "@/lib/domain/design/build-document";
import { snapshot } from "@/lib/domain/production/test-fixtures";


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
      template: builtinTemplateDefinition("heart-location"),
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
