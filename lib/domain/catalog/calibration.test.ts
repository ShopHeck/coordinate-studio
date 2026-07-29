import { describe, expect, it } from "vitest";

import {
  evaluateProductPublicationReadiness,
  storefrontCalibrationSchema,
  storefrontEngravingAreaRecordSchema,
  storefrontEngravingAreaSchema,
} from "@/lib/domain/catalog/calibration";

const validCalibration = {
  profileId: "00000000-0000-4000-8000-000000000101",
  expectedUpdatedAt: "2026-07-28T12:00:00.000Z",
  storefrontMediaAssetId: "00000000-0000-4000-8000-000000000102",
  materialId: "00000000-0000-4000-8000-000000000103",
  templateIds: ["00000000-0000-4000-8000-000000000104"],
  engravingArea: {
    name: "Front face",
    widthMm: 38,
    heightMm: 8,
    marginTopMm: 0.7,
    marginRightMm: 0.9,
    marginBottomMm: 0.7,
    marginLeftMm: 0.9,
  },
  transform: {
    schemaVersion: 1 as const,
    imageFit: "contain" as const,
    overlay: {
      leftPercent: 20,
      topPercent: 42,
      widthPercent: 60,
      heightPercent: 16,
      rotateDeg: 0,
    },
  },
  calibrationNotes: "Matched to the flat front face.",
};

describe("storefront product calibration", () => {
  it("accepts bounded physical geometry and an allowlisted preview transform", () => {
    const result = storefrontCalibrationSchema.parse(validCalibration);
    expect(result.engravingArea.widthMm).toBe(38);
    expect(result.transform.overlay.heightPercent).toBe(16);
  });

  it("rejects safe margins that consume the physical engraving area", () => {
    const result = storefrontCalibrationSchema.safeParse({
      ...validCalibration,
      engravingArea: {
        ...validCalibration.engravingArea,
        marginLeftMm: 19,
        marginRightMm: 19,
      },
    });
    expect(result.success).toBe(false);
  });

  it("accepts persisted geometry records without weakening strict browser input", () => {
    const record = {
      id: "00000000-0000-4000-8000-000000000001",
      ...validCalibration.engravingArea,
    };
    expect(storefrontEngravingAreaRecordSchema.safeParse(record).success).toBe(true);
    expect(storefrontEngravingAreaSchema.safeParse(record).success).toBe(false);
  });

  it("requires every active variant gate before publication", () => {
    const result = evaluateProductPublicationReadiness({
      hasActiveStorefrontLink: true,
      activeTemplateCount: 2,
      variants: [{
        id: "variant-1",
        name: "Matte black",
        materialAssigned: true,
        engravingAreaValid: true,
        approvedRenderProfile: false,
      }],
    });
    expect(result.ready).toBe(false);
    expect(result.gates.find((gate) => gate.code === "VARIANT_RENDER_APPROVAL_REQUIRED")).toMatchObject({
      ready: false,
      variantId: "variant-1",
    });
  });

  it("reports ready only after all deterministic gates pass", () => {
    const result = evaluateProductPublicationReadiness({
      hasActiveStorefrontLink: true,
      activeTemplateCount: 1,
      variants: [{
        id: "variant-1",
        name: "Polished silver",
        materialAssigned: true,
        engravingAreaValid: true,
        approvedRenderProfile: true,
      }],
    });
    expect(result.ready).toBe(true);
    expect(result.gates.every((gate) => gate.ready)).toBe(true);
  });
});
