import { z } from "zod";

export const catalogRenderTransformSchema = z.object({
  schemaVersion: z.literal(1),
  imageFit: z.enum(["contain", "cover"]).default("contain"),
  overlay: z.object({
    leftPercent: z.number().min(0).max(100),
    topPercent: z.number().min(0).max(100),
    widthPercent: z.number().positive().max(100),
    heightPercent: z.number().positive().max(100),
    rotateDeg: z.number().min(-180).max(180).default(0),
  }).strict().refine((value) => value.leftPercent + value.widthPercent <= 100.001 && value.topPercent + value.heightPercent <= 100.001, {
    message: "The calibrated overlay must remain inside the source image.",
  }),
}).strict();

export type CatalogRenderTransform = z.infer<typeof catalogRenderTransformSchema>;
