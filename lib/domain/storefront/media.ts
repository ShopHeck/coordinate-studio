import { z } from "zod";

export const shopifyImageSchema = z.object({
  id: z.string(),
  url: z.string().url(),
  altText: z.string().nullable(),
  width: z.number().int().positive().max(20_000).nullable(),
  height: z.number().int().positive().max(20_000).nullable(),
});

export const shopifyMediaNodeSchema = z.object({
  id: z.string().optional(),
  image: shopifyImageSchema.nullable().optional(),
}).passthrough();

export function normalizeShopifyMediaNodes(
  nodes: Array<z.infer<typeof shopifyMediaNodeSchema>>,
) {
  return nodes.flatMap((media) => media.id && media.image
    ? [{ ...media.image, id: media.id }]
    : []);
}
