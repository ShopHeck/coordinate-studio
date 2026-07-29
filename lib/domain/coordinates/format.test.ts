import { describe, expect, it } from "vitest";

import { formatCoordinates } from "./format";

describe("formatCoordinates", () => {
  it("formats cardinal coordinates without losing hemisphere", () => {
    expect(formatCoordinates(40.6694, -73.9624, "cardinal")).toBe(
      "40.669400° N, 73.962400° W",
    );
  });

  it("formats degrees and decimal minutes", () => {
    expect(formatCoordinates(40.6694, -73.9624, "degrees_decimal_minutes")).toBe(
      "40° 40.164′ N, 73° 57.744′ W",
    );
  });

  it("preserves west and south signs in decimal degrees", () => {
    expect(formatCoordinates(-33.8688, -74.006, "decimal_degrees")).toBe(
      "-33.868800°, -74.006000°",
    );
    expect(formatCoordinates(40.7128, -74.006, "signed")).toBe(
      "+40.712800, -74.006000",
    );
  });

  it("carries rounded minutes and seconds instead of outputting 60", () => {
    expect(formatCoordinates(12.99999999, -45.99999999, "degrees_decimal_minutes")).toBe(
      "13° 0.000′ N, 46° 0.000′ W",
    );
    expect(formatCoordinates(12.99999999, -45.99999999, "degrees_minutes_seconds")).toBe(
      "13° 0′ 0.00″ N, 46° 0′ 0.00″ W",
    );
  });

  it("rejects out-of-range values", () => {
    expect(() => formatCoordinates(91, 0, "signed")).toThrow(RangeError);
  });
});
