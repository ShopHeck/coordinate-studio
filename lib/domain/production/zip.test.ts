import { describe, expect, it } from "vitest";

import { crc32, createZipArchive } from "@/lib/domain/production/zip";

describe("production ZIP archive builder", () => {
  it("computes standard IEEE CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("writes valid local headers, central directory, and EOCD for SVG + CSV entries", () => {
    const zip = createZipArchive([
      { name: "ORD-1001-BAR-v1.svg", data: "<svg></svg>" },
      { name: "manifest.csv", data: "Order,File\nORD-1001,ORD-1001-BAR-v1.svg\n" },
    ]);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(zip.byteLength - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zip.byteLength - 12, true)).toBe(2);
    expect(new TextDecoder().decode(zip)).toContain("ORD-1001-BAR-v1.svg");
    expect(new TextDecoder().decode(zip)).toContain("manifest.csv");
  });
});
