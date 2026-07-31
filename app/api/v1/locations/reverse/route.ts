import { z } from "zod";

import { reverseGeocode } from "@/lib/integrations/maps/mapbox";
import {
  enforceNetworkRateLimit,
  requestRateLimitErrorResponse,
  requestRateLimitPolicies,
} from "@/lib/security/request-rate-limit";

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
const headers = { "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" };

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawLatitude = url.searchParams.get("lat");
  const rawLongitude = url.searchParams.get("lng");
  const query = rawLatitude === null || rawLongitude === null
    ? { success: false as const }
    : querySchema.safeParse({ lat: rawLatitude, lng: rawLongitude });
  if (!query.success) {
    return Response.json(
      { error: { code: "INVALID_COORDINATES", message: "Latitude or longitude is outside its valid range." } },
      { status: 400, headers },
    );
  }

  try {
    await enforceNetworkRateLimit(request, requestRateLimitPolicies.locationSearch);
    return Response.json(
      { data: await reverseGeocode(query.data.lat, query.data.lng, request.signal) },
      { headers },
    );
  } catch (error) {
    const rateLimitResponse = requestRateLimitErrorResponse(error, headers);
    if (rateLimitResponse) return rateLimitResponse;
    const message = error instanceof Error ? error.message : "Reverse geocoding is unavailable.";
    return Response.json({ error: { code: "REVERSE_GEOCODING_UNAVAILABLE", message } }, { status: 503, headers });
  }
}
