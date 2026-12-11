import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/faq", "/merchant-setup", "/shopify-setup", "/changelog", "/support", "/privacy", "/terms", "/data-deletion"],
      disallow: ["/account/", "/api/", "/auth/", "/cart", "/checkout", "/dashboard/", "/design/", "/kiosk/", "/order/", "/shopify"],
    },
    sitemap: "https://studio.ourcoordinates.com/sitemap.xml",
  };
}
