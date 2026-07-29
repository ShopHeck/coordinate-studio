import { describe, expect, it } from "vitest";

import { locationProjectSchema, normalizeLocationProject } from "./project";

describe("location projects", () => {
  it("normalizes customer input into deterministic persisted values", () => {
    const input = locationProjectSchema.parse({
      productVariantId: "00000000-0000-4000-8000-000000000201",
      latitude: 40.6694,
      longitude: -73.9624,
      coordinateFormat: "cardinal",
      placeLabel: "Brooklyn Botanic Garden",
    });
    expect(normalizeLocationProject(input)).toMatchObject({
      name: "Brooklyn Botanic Garden",
      coordinateFormat: "CARDINAL",
      formattedCoordinates: "40.669400° N, 73.962400° W",
    });
  });

  it("does not accept a tenant identifier from the browser contract", () => {
    const result = locationProjectSchema.safeParse({
      tenantId: "00000000-0000-4000-8000-000000000999",
      productVariantId: "00000000-0000-4000-8000-000000000201",
      latitude: 0,
      longitude: 0,
      coordinateFormat: "signed",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).not.toHaveProperty("tenantId");
  });
});
