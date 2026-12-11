import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";

import { describe, expect, it } from "vitest";

import manifest from "@/docs/launch/shopify-app-store-upload-manifest.json";

function pngDimensions(bytes: Buffer) {
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function jpegDimensions(bytes: Buffer) {
  expect(bytes.readUInt16BE(0)).toBe(0xffd8);
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("Invalid JPEG marker.");
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  throw new Error("JPEG dimensions not found.");
}

function verifyAsset(asset: {
  file: string;
  width: number;
  height: number;
  byteSize: number;
  sha256: string;
  altText?: string;
}, expected: { width: number; height: number }) {
  const bytes = readFileSync(asset.file);
  const dimensions = asset.file.endsWith(".png") ? pngDimensions(bytes) : jpegDimensions(bytes);
  expect(dimensions).toEqual(expected);
  expect(dimensions).toEqual({ width: asset.width, height: asset.height });
  expect(statSync(asset.file).size).toBe(asset.byteSize);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(asset.sha256);
  if (asset.altText) {
    expect(asset.altText.length).toBeGreaterThan(0);
    expect(asset.altText.length).toBeLessThanOrEqual(64);
  }
}

describe("Shopify App Store upload media", () => {
  it("locks one feature image and three unique release-candidate screenshots", () => {
    verifyAsset(manifest.appIcon, { width: 1200, height: 1200 });
    verifyAsset(manifest.featureMedia, { width: 1600, height: 900 });
    expect(manifest.desktopScreenshots).toHaveLength(3);
    for (const screenshot of manifest.desktopScreenshots) {
      verifyAsset(screenshot, { width: 1600, height: 900 });
    }
    expect(new Set(manifest.desktopScreenshots.map(({ sha256 }) => sha256)).size).toBe(3);
  });

  it("uses unique upload positions, files, and accessible descriptions", () => {
    expect(manifest.desktopScreenshots.map(({ position }) => position)).toEqual([1, 2, 3]);
    expect(new Set(manifest.desktopScreenshots.map(({ file }) => file)).size).toBe(3);
    expect(new Set(manifest.desktopScreenshots.map(({ altText }) => altText)).size).toBe(3);
  });
});
