import { describe, expect, it } from "vitest";

import {
  evidenceCutoff,
  retentionCutoff,
  retryDelaySeconds,
} from "@/lib/domain/privacy/jobs";

describe("durable privacy job policy", () => {
  it("uses bounded exponential retry delays", () => {
    expect(retryDelaySeconds(1)).toBe(30);
    expect(retryDelaySeconds(2)).toBe(60);
    expect(retryDelaySeconds(3)).toBe(120);
    expect(retryDelaySeconds(99)).toBe(21_600);
  });

  it("calculates retention cutoffs in UTC-safe elapsed time", () => {
    const now = new Date("2026-07-29T12:00:00.000Z");
    expect(retentionCutoff(now, 90).toISOString()).toBe("2026-04-30T12:00:00.000Z");
    expect(evidenceCutoff(now).toISOString()).toBe("2024-07-29T12:00:00.000Z");
  });
});
