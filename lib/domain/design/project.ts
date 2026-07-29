import type { CoordinateFormat as PrismaCoordinateFormat } from "@prisma/client";
import { z } from "zod";

import { formatCoordinates, type CoordinateFormat as ApiCoordinateFormat } from "@/lib/domain/coordinates/format";

export const apiCoordinateFormats = [
  "decimal_degrees",
  "degrees_decimal_minutes",
  "degrees_minutes_seconds",
  "compact",
  "cardinal",
  "signed",
] as const satisfies readonly ApiCoordinateFormat[];

export const locationProjectSchema = z.object({
  productVariantId: z.string().uuid(),
  name: z.string().trim().min(1).max(120).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  coordinateFormat: z.enum(apiCoordinateFormats),
  placeProvider: z.string().trim().min(1).max(40).optional(),
  placeProviderId: z.string().trim().min(1).max(240).optional(),
  placeLabel: z.string().trim().min(1).max(240).optional(),
  placeAddress: z.string().trim().min(1).max(500).optional(),
});

export const updateLocationProjectSchema = locationProjectSchema.extend({
  expectedVersion: z.number().int().positive(),
});

export type LocationProjectInput = z.infer<typeof locationProjectSchema>;
export type UpdateLocationProjectInput = z.infer<typeof updateLocationProjectSchema>;

const prismaFormatByApi: Record<ApiCoordinateFormat, PrismaCoordinateFormat> = {
  decimal_degrees: "DECIMAL_DEGREES",
  degrees_decimal_minutes: "DEGREES_DECIMAL_MINUTES",
  degrees_minutes_seconds: "DEGREES_MINUTES_SECONDS",
  compact: "COMPACT",
  cardinal: "CARDINAL",
  signed: "SIGNED",
};

const apiFormatByPrisma: Record<PrismaCoordinateFormat, ApiCoordinateFormat> = {
  DECIMAL_DEGREES: "decimal_degrees",
  DEGREES_DECIMAL_MINUTES: "degrees_decimal_minutes",
  DEGREES_MINUTES_SECONDS: "degrees_minutes_seconds",
  COMPACT: "compact",
  CARDINAL: "cardinal",
  SIGNED: "signed",
};

export function toPrismaCoordinateFormat(format: ApiCoordinateFormat) {
  return prismaFormatByApi[format];
}

export function toApiCoordinateFormat(format: PrismaCoordinateFormat) {
  return apiFormatByPrisma[format];
}

export function normalizeLocationProject(input: LocationProjectInput) {
  return {
    ...input,
    name: input.name ?? input.placeLabel ?? "Meaningful location",
    coordinateFormat: toPrismaCoordinateFormat(input.coordinateFormat),
    formattedCoordinates: formatCoordinates(input.latitude, input.longitude, input.coordinateFormat),
  };
}
