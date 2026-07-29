"use client";

import { MapPin } from "lucide-react";
import { useEffect, useRef } from "react";

type Coordinates = { latitude: number; longitude: number };

type LocationMapProps = {
  token?: string;
  coordinates: Coordinates;
  onCoordinateCommit: (coordinates: Coordinates) => void;
};

export function LocationMap({ token, coordinates, onCoordinateCommit }: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("mapbox-gl").Map | null>(null);
  const markerRef = useRef<import("mapbox-gl").Marker | null>(null);
  const onCommitRef = useRef(onCoordinateCommit);
  const initialCoordinatesRef = useRef(coordinates);

  useEffect(() => {
    onCommitRef.current = onCoordinateCommit;
  }, [onCoordinateCommit]);

  useEffect(() => {
    if (!token || !containerRef.current || mapRef.current) return;
    let cancelled = false;

    void import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (cancelled || !containerRef.current) return;
      mapboxgl.accessToken = token;
      const map = new mapboxgl.Map({
        container: containerRef.current,
        style: "mapbox://styles/mapbox/standard",
        center: [initialCoordinatesRef.current.longitude, initialCoordinatesRef.current.latitude],
        zoom: 13.5,
        attributionControl: true,
      });
      const marker = new mapboxgl.Marker({ color: "#171714", draggable: true })
        .setLngLat([initialCoordinatesRef.current.longitude, initialCoordinatesRef.current.latitude])
        .addTo(map);

      marker.on("dragend", () => {
        const point = marker.getLngLat();
        onCommitRef.current({ latitude: point.lat, longitude: point.lng });
      });
      map.on("click", (event) => {
        marker.setLngLat(event.lngLat);
        onCommitRef.current({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
      });
      map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;
      markerRef.current = marker;
    });

    return () => {
      cancelled = true;
      markerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    const next: [number, number] = [coordinates.longitude, coordinates.latitude];
    markerRef.current.setLngLat(next);
    mapRef.current.easeTo({ center: next, duration: 300 });
  }, [coordinates.latitude, coordinates.longitude]);

  if (!token) {
    return (
      <div className="map-placeholder map-manual" role="img" aria-label="Manual coordinate mode map placeholder">
        <div className="map-road road-one" /><div className="map-road road-two" /><div className="map-road road-three" />
        <span className="map-pin"><MapPin aria-hidden="true" /></span>
        <div className="map-fallback-copy">
          <strong>Manual coordinate mode</strong>
          <span>Add a Mapbox token to search and move the pin on a live map.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="location-map-shell">
      <div className="location-map" ref={containerRef} aria-label="Interactive location map" />
      <p className="map-help">Drag the marker or click the map to refine the exact point.</p>
    </div>
  );
}
