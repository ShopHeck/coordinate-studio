import { describe, expect, it } from "vitest";

import { safeLocalPath } from "@/lib/security/redirect";

describe("safeLocalPath", () => {
  it("preserves local routes and their query strings", () => {
    expect(safeLocalPath("/design/123?mode=review")).toBe("/design/123?mode=review");
  });

  it.each([
    ["https://attacker.example", "/account/designs"],
    ["//attacker.example", "/account/designs"],
    ["/\\attacker.example", "/account/designs"],
    ["/%5cattacker.example", "/account/designs"],
    ["/%2fattacker.example", "/account/designs"],
    ["/design\nlocation", "/account/designs"],
  ])("rejects unsafe redirect %s", (value, expected) => {
    expect(safeLocalPath(value)).toBe(expected);
  });
});
