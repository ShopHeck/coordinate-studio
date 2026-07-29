import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import { headers } from "next/headers";

import "mapbox-gl/dist/mapbox-gl.css";
import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const sans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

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
    icons: { icon: "/favicon.svg" },
    openGraph: {
      title: "Coordinate Studio",
      description: "From a memory on the map to an engraving-ready design.",
      type: "website",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "Coordinate Studio product preview" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Coordinate Studio",
      description: "From a memory on the map to an engraving-ready design.",
      images: ["/og.png"],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable}`}>{children}</body>
    </html>
  );
}
