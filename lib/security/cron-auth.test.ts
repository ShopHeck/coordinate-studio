import { describe, expect, it } from "vitest";

import { hasValidCronAuthorization } from "@/lib/security/cron-auth";

describe("scheduled worker authorization", () => {
  const secret = "a-secure-test-secret-that-is-longer-than-32-characters";

  it("accepts only an exact bearer token", () => {
    expect(hasValidCronAuthorization(`Bearer ${secret}`, secret)).toBe(true);
    expect(hasValidCronAuthorization(`Bearer ${secret}x`, secret)).toBe(false);
    expect(hasValidCronAuthorization(secret, secret)).toBe(false);
  });

  it("fails closed for absent or weak configuration", () => {
    expect(hasValidCronAuthorization(null, secret)).toBe(false);
    expect(hasValidCronAuthorization(`Bearer ${secret}`, undefined)).toBe(false);
    expect(hasValidCronAuthorization("Bearer short", "short")).toBe(false);
  });
});
