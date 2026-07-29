import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const nextConfig: NextConfig = {
  turbopack: { root: dirname(fileURLToPath(import.meta.url)) },
  logging: {
    // Shopify may place a short-lived ID token in the embedded launch URL.
    // The route performs its own safe lifecycle logging; never echo that URL.
    incomingRequests: { ignore: [/^\/shopify(?:\?|$)/, /^\/api\/shopify\/storefront(?:\/|\?|$)/] },
  },
};

export default nextConfig;
