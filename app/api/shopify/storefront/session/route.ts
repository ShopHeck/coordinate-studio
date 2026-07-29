import {
  createShopifyStorefrontSession,
  shopifyStorefrontErrorResponse,
  shopifyStorefrontHeaders,
} from "@/lib/application/shopify-storefront";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const data = await createShopifyStorefrontSession(request);
    return Response.json({ data }, { status: 201, headers: shopifyStorefrontHeaders });
  } catch (error) {
    const response = shopifyStorefrontErrorResponse(error);
    if (response) return response;
    console.error("shopify_storefront.session_failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ error: { code: "SHOPIFY_STOREFRONT_UNAVAILABLE" } }, {
      status: 503,
      headers: shopifyStorefrontHeaders,
    });
  }
}

