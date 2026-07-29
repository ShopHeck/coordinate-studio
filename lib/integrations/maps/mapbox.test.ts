import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { searchPlaces } from "@/lib/integrations/maps/mapbox";

const previousToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

afterEach(() => {
  vi.unstubAllGlobals();
  if (previousToken === undefined) delete process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
  else process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = previousToken;
});

describe("Mapbox geocoding v6", () => {
  it("does not send the unsupported legacy poi type", async () => {
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = "pk.test";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      features: [{
        id: "neighborhood.test",
        geometry: { coordinates: [-73.9855, 40.758] },
        properties: {
          name: "Times Square",
          place_formatted: "New York, New York",
        },
      }],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const places = await searchPlaces("Times Square, New York");
    const requestUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));

    expect(requestUrl.pathname).toBe("/search/geocode/v6/forward");
    expect(requestUrl.searchParams.get("types")).toBeNull();
    expect(requestUrl.searchParams.get("q")).toBe("Times Square, New York");
    expect(places).toEqual([{
      providerId: "neighborhood.test",
      label: "Times Square",
      address: "New York, New York",
      latitude: 40.758,
      longitude: -73.9855,
    }]);
  });
});
