import {
  searchShopifyStorefrontPlaces,
  shopifyStorefrontErrorResponse,
  shopifyStorefrontHeaders,
} from "@/lib/application/shopify-storefront";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    return Response.json({ data: await searchShopifyStorefrontPlaces(request) }, {
      headers: shopifyStorefrontHeaders,
    });
  } catch (error) {
    const response = shopifyStorefrontErrorResponse(error);
    if (response) return response;
    console.error("shopify_storefront.place_search_failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ error: { code: "SHOPIFY_STOREFRONT_PLACE_SEARCH_UNAVAILABLE" } }, {
      status: 503,
      headers: shopifyStorefrontHeaders,
    });
  }
}

