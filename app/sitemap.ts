import type { MetadataRoute } from "next";

const siteUrl = "https://studio.ourcoordinates.com";
const lastModified = new Date("2026-08-01T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteUrl, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${siteUrl}/merchant-setup`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${siteUrl}/faq`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/support`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/changelog`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.5 },
    { url: `${siteUrl}/terms`, lastModified, changeFrequency: "yearly", priority: 0.5 },
    { url: `${siteUrl}/data-deletion`, lastModified, changeFrequency: "yearly", priority: 0.5 },
  ];
}
