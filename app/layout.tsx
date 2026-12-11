import type { Metadata } from "next";
import { headers } from "next/headers";

import "mapbox-gl/dist/mapbox-gl.css";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const metadataBase = new URL(`${protocol}://${host}`);

  return {
    metadataBase,
    title: {
      default: "Coordinate Studio",
      template: "%s · Coordinate Studio",
    },
    description:
      "Create location-inspired personalized designs and prepare accurate engraving files in one production workspace.",
    applicationName: "Coordinate Studio",
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    icons: { icon: "/favicon.svg" },
    openGraph: {
      title: "Coordinate Studio",
      description: "Add location personalization and engraving previews, then prepare production-ready SVG files.",
      type: "website",
      siteName: "Coordinate Studio",
      locale: "en_US",
      url: "/",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "Coordinate Studio product preview" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Coordinate Studio",
      description: "Add location personalization and engraving previews, then prepare production-ready SVG files.",
      images: ["/og.png"],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
