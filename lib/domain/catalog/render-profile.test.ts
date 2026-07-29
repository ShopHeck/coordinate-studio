import { describe, expect, it } from "vitest";

import { catalogRenderTransformSchema } from "@/lib/domain/catalog/render-profile";

describe("catalog render profile", () => {
  it("accepts only bounded, allowlisted calibration values", () => {
    expect(catalogRenderTransformSchema.parse({
      schemaVersion: 1,
      imageFit: "contain",
      overlay: { leftPercent: 20, topPercent: 30, widthPercent: 60, heightPercent: 15, rotateDeg: 0 },
    }).overlay.widthPercent).toBe(60);
  });

  it("rejects overlays that leave the imported source image", () => {
    expect(catalogRenderTransformSchema.safeParse({
      schemaVersion: 1,
      imageFit: "cover",
      overlay: { leftPercent: 80, topPercent: 20, widthPercent: 30, heightPercent: 20, rotateDeg: 0 },
    }).success).toBe(false);
  });
});
