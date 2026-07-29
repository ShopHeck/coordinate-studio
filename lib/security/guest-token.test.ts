import { describe, expect, it } from "vitest";

import { createGuestToken, hashGuestToken, isGuestToken } from "./guest-token";

describe("guest tokens", () => {
  it("creates high-entropy opaque tokens and stores only deterministic HMACs", async () => {
    const token = createGuestToken();
    const secret = "a-secure-test-secret-that-is-at-least-32-characters";
    expect(isGuestToken(token)).toBe(true);
    expect(await hashGuestToken(token, secret)).toHaveLength(64);
    expect(await hashGuestToken(token, secret)).toBe(await hashGuestToken(token, secret));
    expect(await hashGuestToken(token, secret)).not.toContain(token);
  });

  it("rejects malformed tokens", async () => {
    await expect(hashGuestToken("short", "a-secure-test-secret-that-is-at-least-32-characters")).rejects.toThrow(
      "INVALID_GUEST_TOKEN",
    );
  });
});
