import "server-only";

import { z } from "zod";

import {
  approveStorefrontDesign,
  authorizeStorefrontPlaceSearch,
  previewStorefrontDesign,
  startStorefrontDesignSession,
  StorefrontDesignRepositoryError,
} from "@/lib/db/storefront-design-repository";
import {
  approveStorefrontDesignSchema,
  storefrontDesignInputSchema,
  storefrontPlaceSearchSchema,
  startStorefrontDesignSessionSchema,
} from "@/lib/domain/storefront/design-session";
import { searchPlaces } from "@/lib/integrations/maps/mapbox";
import {
  ShopifyAppProxyError,
} from "@/lib/security/shopify-app-proxy";
import { verifyShopifyAppProxyRequest } from "@/lib/security/shopify-app-proxy-server";

export const shopifyStorefrontHeaders = {
  "cache-control": "private, no-store",
  "content-type": "application/json; charset=utf-8",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex, nofollow",
};

export async function parseShopifyStorefrontRequest<T extends z.ZodType>(
  request: Request,
  schema: T,
) {
  const proxy = await verifyShopifyAppProxyRequest(request);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    throw new ShopifyStorefrontApplicationError("SHOPIFY_STOREFRONT_INPUT_INVALID", parsed.error);
  }
  return { proxy, data: parsed.data as z.infer<T> };
}

export class ShopifyStorefrontApplicationError extends Error {
  constructor(
    public readonly code: "SHOPIFY_STOREFRONT_INPUT_INVALID",
    public readonly validation?: z.ZodError,
  ) {
    super(code);
  }
}

export function shopifyStorefrontErrorResponse(error: unknown) {
  if (error instanceof ShopifyAppProxyError) {
    return Response.json({ error: { code: error.code } }, {
      status: 401,
      headers: shopifyStorefrontHeaders,
    });
  }
  if (error instanceof ShopifyStorefrontApplicationError) {
    return Response.json({
      error: {
        code: error.code,
        fields: error.validation?.flatten().fieldErrors,
      },
    }, { status: 400, headers: shopifyStorefrontHeaders });
  }
  if (error instanceof StorefrontDesignRepositoryError) {
    const status = error.code === "STOREFRONT_PERSONALIZATION_PAUSED"
      ? 503
      : error.code === "STOREFRONT_SESSION_EXPIRED"
      ? 410
      : error.code === "STOREFRONT_DESIGN_UNSAFE"
        || error.code === "STOREFRONT_AREA_REQUIRED"
        || error.code === "STOREFRONT_TEMPLATE_UNAVAILABLE"
        || error.code === "STOREFRONT_RENDER_UNAVAILABLE"
        ? 422
        : error.code === "STOREFRONT_SESSION_CONFLICT"
          ? 409
          : 404;
    return Response.json({ error: { code: error.code } }, {
      status,
      headers: shopifyStorefrontHeaders,
    });
  }
  if (error instanceof z.ZodError) {
    return Response.json({ error: { code: "SHOPIFY_STOREFRONT_INPUT_INVALID" } }, {
      status: 400,
      headers: shopifyStorefrontHeaders,
    });
  }
  return null;
}

export async function createShopifyStorefrontSession(request: Request) {
  const { proxy, data } = await parseShopifyStorefrontRequest(
    request,
    startStorefrontDesignSessionSchema,
  );
  return startStorefrontDesignSession({
    shopDomain: proxy.shopDomain,
    ...data,
  });
}

export async function searchShopifyStorefrontPlaces(request: Request) {
  const { proxy, data } = await parseShopifyStorefrontRequest(request, storefrontPlaceSearchSchema);
  const input = data;
  await authorizeStorefrontPlaceSearch({
    shopDomain: proxy.shopDomain,
    sessionId: input.sessionId,
    sessionToken: input.sessionToken,
  });
  return searchPlaces(input.query, {
    signal: request.signal,
    proximity: input.proximity
      ? [input.proximity.longitude, input.proximity.latitude]
      : undefined,
  });
}

export async function previewShopifyStorefrontSession(request: Request) {
  const { proxy, data } = await parseShopifyStorefrontRequest(request, storefrontDesignInputSchema);
  return previewStorefrontDesign({
    shopDomain: proxy.shopDomain,
    design: data,
  });
}

export async function approveShopifyStorefrontSession(request: Request) {
  const { proxy, data } = await parseShopifyStorefrontRequest(request, approveStorefrontDesignSchema);
  return approveStorefrontDesign({
    shopDomain: proxy.shopDomain,
    design: data,
  });
}
