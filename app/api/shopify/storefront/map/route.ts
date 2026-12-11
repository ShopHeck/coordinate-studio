import { z } from "zod";

import {
  shopifyStorefrontErrorResponse,
  shopifyStorefrontHeaders,
} from "@/lib/application/shopify-storefront";
import { fetchStaticMapImage } from "@/lib/integrations/maps/mapbox";
import {
  enforceNetworkRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";
import { verifyShopifyAppProxyRequest } from "@/lib/security/shopify-app-proxy-server";

export const dynamic = "force-dynamic";

const mapQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-85).max(85),
  lng: z.coerce.number().finite().min(-180).max(180),
  z: z.coerce.number().finite().min(2).max(18).default(15),
});

export async function GET(request: Request) {
  try {
    await verifyShopifyAppProxyRequest(request);
    await enforceNetworkRateLimit(request, requestRateLimitPolicies.storefrontMapTile);
    const url = new URL(request.url);
    const parsed = mapQuerySchema.safeParse({
      lat: url.searchParams.get("lat"),
      lng: url.searchParams.get("lng"),
      z: url.searchParams.get("z") ?? "15",
    });
    if (!parsed.success) {
      return Response.json(
        { error: { code: "SHOPIFY_STOREFRONT_INPUT_INVALID" } },
        { status: 400, headers: shopifyStorefrontHeaders },
      );
    }

    const image = await fetchStaticMapImage({
      latitude: parsed.data.lat,
      longitude: parsed.data.lng,
      zoom: parsed.data.z,
      signal: request.signal,
    });

    return new Response(image.body, {
      status: 200,
      headers: {
        "content-type": image.contentType,
        "cache-control": "private, max-age=600",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex, nofollow",
      },
    });
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, shopifyStorefrontHeaders);
    if (rateLimitResponse) return rateLimitResponse;
    const response = shopifyStorefrontErrorResponse(error);
    if (response) return response;
    console.error("shopify_storefront.map_failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: { code: "SHOPIFY_STOREFRONT_MAP_UNAVAILABLE" } },
      { status: 503, headers: shopifyStorefrontHeaders },
    );
  }
}
