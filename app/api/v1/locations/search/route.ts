import { z } from "zod";

import { searchPlaces } from "@/lib/integrations/maps/mapbox";

const searchSchema = z.string().trim().min(3).max(160);
const coordinateSchema = z.coerce.number().finite();

export async function GET(request: Request) {
  const query = searchSchema.safeParse(new URL(request.url).searchParams.get("q"));
  if (!query.success) {
    return Response.json(
      { error: { code: "INVALID_QUERY", message: "Search query must be between 3 and 160 characters." } },
      { status: 400 },
    );
  }

  try {
    const url = new URL(request.url);
    const rawLatitude = url.searchParams.get("lat");
    const rawLongitude = url.searchParams.get("lng");
    const latitude = coordinateSchema.safeParse(rawLatitude);
    const longitude = coordinateSchema.safeParse(rawLongitude);
    const proximity = rawLatitude !== null && rawLongitude !== null && latitude.success && longitude.success
      && latitude.data >= -90 && latitude.data <= 90
      && longitude.data >= -180 && longitude.data <= 180
      ? [longitude.data, latitude.data] as [number, number]
      : undefined;
    return Response.json(
      { data: await searchPlaces(query.data, { signal: request.signal, proximity }) },
      { headers: { "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Place search is unavailable.";
    return Response.json({ error: { code: "PLACE_SEARCH_UNAVAILABLE", message } }, { status: 503 });
  }
}
