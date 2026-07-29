import { describe, expect, it } from "vitest";

import { roleCan } from "./tenant-access";

describe("tenant role capabilities", () => {
  it("keeps customer and kiosk roles outside production", () => {
    expect(roleCan("CUSTOMER", "production:read")).toBe(false);
    expect(roleCan("KIOSK_DEVICE", "export:generate")).toBe(false);
  });

  it("lets designers review but not mutate production", () => {
    expect(roleCan("DESIGNER", "production:read")).toBe(true);
    expect(roleCan("DESIGNER", "production:manage")).toBe(false);
    expect(roleCan("DESIGNER", "export:generate")).toBe(false);
  });

  it("lets production operators transition jobs and generate exports", () => {
    expect(roleCan("PRODUCTION_OPERATOR", "production:manage")).toBe(true);
    expect(roleCan("PRODUCTION_OPERATOR", "export:generate")).toBe(true);
  });

  it("limits privacy request management to owners and administrators", () => {
    expect(roleCan("BUSINESS_OWNER", "privacy:manage")).toBe(true);
    expect(roleCan("ADMINISTRATOR", "privacy:manage")).toBe(true);
    expect(roleCan("DESIGNER", "privacy:manage")).toBe(false);
    expect(roleCan("PRODUCTION_OPERATOR", "privacy:manage")).toBe(false);
    expect(roleCan("CUSTOMER", "privacy:manage")).toBe(false);
  });
});
