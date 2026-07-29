import { z } from "zod";

export const designElementSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    id: z.string().uuid(),
    content: z.string().min(1).max(120),
    xMm: z.number(),
    yMm: z.number(),
    fontFamily: z.string().min(1),
    fontSizeMm: z.number().positive().max(30),
    letterSpacingMm: z.number().min(-2).max(10).default(0),
    alignment: z.enum(["left", "center", "right"]).default("center"),
  }),
  z.object({
    type: z.literal("icon"),
    id: z.string().uuid(),
    iconKey: z.enum(["heart", "compass", "location", "custom"]),
    xMm: z.number(),
    yMm: z.number(),
    widthMm: z.number().positive(),
    heightMm: z.number().positive(),
  }),
  z.object({
    type: z.literal("divider"),
    id: z.string().uuid(),
    xMm: z.number(),
    yMm: z.number(),
    widthMm: z.number().positive(),
    strokeWidthMm: z.number().positive().max(2),
  }),
]);

export const designRecommendationSchema = z.object({
  schemaVersion: z.literal(1),
  intentSummary: z.string().max(240),
  templateSlug: z.string().min(1).max(80),
  confidence: z.number().min(0).max(1),
  coordinateFormat: z.enum([
    "decimal_degrees",
    "degrees_decimal_minutes",
    "degrees_minutes_seconds",
    "compact",
    "cardinal",
    "signed",
  ]),
  elements: z.array(designElementSchema).max(20),
  warnings: z.array(z.string().max(160)).max(10),
});

export type DesignRecommendation = z.infer<typeof designRecommendationSchema>;
