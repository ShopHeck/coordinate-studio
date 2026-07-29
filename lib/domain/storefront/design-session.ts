import { z } from "zod";

import { apiCoordinateFormats } from "@/lib/domain/design/project";
import { personalizationSchema } from "@/lib/domain/design/studio";
import { isGuestToken } from "@/lib/security/guest-token";

const shopifyNumericId = z.string().regex(/^\d{1,32}$/);
const sessionToken = z.string().refine(isGuestToken, "Invalid storefront session token.");

export const startStorefrontDesignSessionSchema = z.object({
  productId: shopifyNumericId,
  variantId: shopifyNumericId,
}).strict();

export const storefrontSessionCredentialSchema = z.object({
  sessionId: z.string().uuid(),
  sessionToken,
}).strict();

export const storefrontPlaceSearchSchema = storefrontSessionCredentialSchema.extend({
  query: z.string().trim().min(3).max(160),
  proximity: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }).strict().optional(),
}).strict();

export const storefrontDesignInputSchema = storefrontSessionCredentialSchema.extend({
  location: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    coordinateFormat: z.enum(apiCoordinateFormats),
    placeProvider: z.string().trim().min(1).max(40).optional(),
    placeProviderId: z.string().trim().min(1).max(240).optional(),
    placeLabel: z.string().trim().min(1).max(240).optional(),
    placeAddress: z.string().trim().min(1).max(500).optional(),
  }).strict(),
  personalization: personalizationSchema,
}).strict();

export const approveStorefrontDesignSchema = storefrontDesignInputSchema.extend({
  confirmation: z.object({
    spelling: z.literal(true),
    location: z.literal(true),
    production: z.literal(true),
  }).strict(),
}).strict();

export type StorefrontDesignInput = z.infer<typeof storefrontDesignInputSchema>;

export function shopifyProductGid(id: string) {
  return `gid://shopify/Product/${shopifyNumericId.parse(id)}`;
}

export function shopifyVariantGid(id: string) {
  return `gid://shopify/ProductVariant/${shopifyNumericId.parse(id)}`;
}

export function shopifyNumericIdFromGid(value: string, resource: "Product" | "ProductVariant") {
  const match = new RegExp(`^gid://shopify/${resource}/(\\d{1,32})$`).exec(value);
  if (!match) throw new Error("INVALID_SHOPIFY_RESOURCE_ID");
  return match[1];
}

