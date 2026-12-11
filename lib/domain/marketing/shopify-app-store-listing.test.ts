import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import listing from "@/docs/launch/shopify-app-store-listing.en.json";
import media from "@/docs/launch/shopify-app-store-upload-manifest.json";
import { shopifyPlanEntitlements } from "@/lib/domain/billing/shopify-app-pricing";

describe("Shopify App Store listing contract", () => {
  it("fits Shopify's core listing field limits", () => {
    expect(listing.appName.length).toBeLessThanOrEqual(30);
    expect(listing.introduction.length).toBeLessThanOrEqual(100);
    expect(listing.details.length).toBeLessThanOrEqual(500);
    expect(listing.features).toHaveLength(5);
    expect(listing.features.every((feature) => feature.length <= 80)).toBe(true);
  });

  it("matches the production app name and declares the real channel and language requirements", () => {
    const productionConfig = readFileSync("shopify.app.production.toml", "utf8");
    expect(productionConfig).toMatch(/^name\s*=\s*"Coordinate Studio"$/m);
    expect(listing.appName).toBe("Coordinate Studio");
    expect(listing.locale).toBe("en");
    expect(listing.requirements).toEqual({
      onlineStore: true,
      merchantUiLanguages: ["English"],
      geographicRestrictions: [],
    });
  });

  it("uses distinct discovery terms without prohibited Shopify or competitor terms", () => {
    expect(listing.discovery.subtitle.length).toBeLessThanOrEqual(62);
    expect(listing.discovery.searchTerms).toHaveLength(5);
    expect(new Set(listing.discovery.searchTerms).size).toBe(5);
    expect(listing.discovery.searchTerms.every((term) => term.length <= 20)).toBe(true);
    expect(listing.discovery.searchTerms.join(" ").toLowerCase()).not.toContain("shopify");
  });

  it("fits web search and accessible media field limits", () => {
    expect(listing.discovery.webTitle.length).toBeLessThanOrEqual(60);
    expect(listing.discovery.webMetaDescription.length).toBeLessThanOrEqual(160);
    expect(listing.featureMediaAltText.length).toBeLessThanOrEqual(64);
    expect(listing.desktopScreenshotAltText).toHaveLength(3);
    expect(listing.desktopScreenshotAltText.every((text) => text.length <= 64)).toBe(true);
  });

  it("keeps the uploaded media descriptions identical to the listing contract", () => {
    expect(media.featureMedia.altText).toBe(listing.featureMediaAltText);
    expect(media.desktopScreenshots.map(({ altText }) => altText)).toEqual(listing.desktopScreenshotAltText);
  });

  it("avoids unsupported rankings, guarantees, testimonials, and statistics outside pricing", () => {
    const publicCopy = JSON.stringify({
      introduction: listing.introduction,
      details: listing.details,
      features: listing.features,
      discovery: listing.discovery,
      media: [listing.featureMediaAltText, ...listing.desktopScreenshotAltText],
    }).toLowerCase();
    expect(publicCopy).not.toMatch(/\b(first|best|only|guarantee(?:d|s)?|testimonial|rating)\b/);
    expect(publicCopy).not.toMatch(/\b(?:customer|merchant|user) reviews?\b/);
    expect(publicCopy).not.toMatch(/(?:#\s*1|\bnumber one\b|\b\d+(?:\.\d+)?%\b|\b\d+(?:\.\d+)?x\b)/);
  });

  it("keeps every public resource on the production origin and out of trademarked paths", () => {
    for (const value of Object.values(listing.resources)) {
      const url = new URL(value);
      expect(url.origin).toBe("https://studio.ourcoordinates.com");
      expect(url.pathname.toLowerCase()).not.toContain("shopify");
      expect(url.pathname.toLowerCase()).not.toContain("example");
    }
  });

  it("keeps public plan descriptions concise and complete", () => {
    for (const plan of Object.values(listing.pricing)) {
      expect(plan.displayName.length).toBeLessThanOrEqual(18);
      expect(plan.features.length).toBeGreaterThanOrEqual(3);
      expect(plan.features.length).toBeLessThanOrEqual(8);
      expect(plan.features.every((feature) => feature.length <= 40)).toBe(true);
    }
  });

  it("does not promise unfinished staff, location, or kiosk workflows", () => {
    const planCopy = JSON.stringify(listing.pricing).toLowerCase();
    expect(planCopy).not.toContain("staff");
    expect(planCopy).not.toContain("store location");
    expect(planCopy).not.toContain("kiosk");
  });

  it("keeps public product and export allowances aligned with server policy", () => {
    for (const key of ["starter", "studio", "scale"] as const) {
      const entitlements = shopifyPlanEntitlements[key];
      expect(listing.pricing[key].features).toContain(
        `${entitlements.maxPublishedProducts.toLocaleString("en-US")} personalized products`,
      );
      expect(listing.pricing[key].features).toContain(
        `${entitlements.includedProductionExports.toLocaleString("en-US")} ready SVG exports`,
      );
    }
  });
});
