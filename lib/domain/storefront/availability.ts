import { z } from "zod";

export const SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG = "shopify-storefront-personalization";

export const storefrontAvailabilityUpdateSchema = z.object({
  enabled: z.boolean(),
}).strict();
