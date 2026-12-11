import "server-only";

import { z } from "zod";

import { requireEnv } from "@/lib/config/env";

const mapboxResponseSchema = z.object({
  features: z.array(z.object({
    id: z.string(),
    geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
    properties: z.object({
      name: z.string().optional(),
      full_address: z.string().optional(),
      place_formatted: z.string().optional(),
    }).passthrough(),
  })),
});

export type PlaceSearchResult = {
  providerId: string;
  label: string;
  address: string | null;
  latitude: number;
  longitude: number;
};

function providerToken() {
  return process.env.MAPBOX_SECRET_ACCESS_TOKEN ?? requireEnv("NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN");
}

function requestSignal(signal?: AbortSignal) {
  return signal ? AbortSignal.any([signal, AbortSignal.timeout(6000)]) : AbortSignal.timeout(6000);
}

function normalizeFeatures(payload: z.infer<typeof mapboxResponseSchema>): PlaceSearchResult[] {
  return payload.features.map((feature) => ({
    providerId: feature.id,
    label: feature.properties.name ?? feature.properties.full_address ?? "Selected place",
    address: feature.properties.full_address ?? feature.properties.place_formatted ?? null,
    longitude: feature.geometry.coordinates[0],
    latitude: feature.geometry.coordinates[1],
  }));
}

export async function searchPlaces(
  query: string,
  options: { signal?: AbortSignal; proximity?: [number, number] } = {},
): Promise<PlaceSearchResult[]> {
  const url = new URL("https://api.mapbox.com/search/geocode/v6/forward");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "5");
  // Geocoding v6 rejects the legacy `poi` type. Leaving `types` unset keeps
  // supported address, street, neighborhood, locality, and place results.
  url.searchParams.set("access_token", providerToken());
  if (options.proximity) url.searchParams.set("proximity", options.proximity.join(","));

  const response = await fetch(url, { signal: requestSignal(options.signal), headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Mapbox place search failed with status ${response.status}.`);
  return normalizeFeatures(mapboxResponseSchema.parse(await response.json()));
}

export async function reverseGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<PlaceSearchResult | null> {
  const url = new URL("https://api.mapbox.com/search/geocode/v6/reverse");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("limit", "1");
  url.searchParams.set("access_token", providerToken());
  const response = await fetch(url, { signal: requestSignal(signal), headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Mapbox reverse geocoding failed with status ${response.status}.`);
  return normalizeFeatures(mapboxResponseSchema.parse(await response.json()))[0] ?? null;
}

export async function fetchStaticMapImage(input: {
  latitude: number;
  longitude: number;
  zoom: number;
  width?: number;
  height?: number;
  signal?: AbortSignal;
}): Promise<{ body: ArrayBuffer; contentType: string }> {
  const width = Math.min(800, Math.max(200, Math.round(input.width ?? 480)));
  const height = Math.min(500, Math.max(160, Math.round(input.height ?? 240)));
  const zoom = Math.min(18, Math.max(2, Number(input.zoom.toFixed(2))));
  const lat = Math.min(85, Math.max(-85, input.latitude)).toFixed(6);
  const lng = Math.min(180, Math.max(-180, input.longitude)).toFixed(6);
  const url = new URL(
    `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/${lng},${lat},${zoom},0/${width}x${height}@2x`,
  );
  url.searchParams.set("access_token", providerToken());
  url.searchParams.set("logo", "false");
  url.searchParams.set("attribution", "false");

  const response = await fetch(url, {
    signal: requestSignal(input.signal),
    headers: { accept: "image/png" },
  });
  if (!response.ok) throw new Error(`Mapbox static map failed with status ${response.status}.`);
  return {
    body: await response.arrayBuffer(),
    contentType: response.headers.get("content-type") ?? "image/png",
  };
}
