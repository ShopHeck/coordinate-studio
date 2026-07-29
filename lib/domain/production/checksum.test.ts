import { describe, expect, it } from "vitest";

import { sha256Hex } from "./checksum";

describe("production file checksums", () => {
  it("creates a stable SHA-256 checksum", async () => {
    expect(await sha256Hex(new TextEncoder().encode("coordinate-studio"))).toBe(
      "4f168401ab11946378949e61e024fcc27d78bcdeae86c4139c2da8056b1efcdd",
    );
  });
});
