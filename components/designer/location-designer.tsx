"use client";

import { Check, ChevronDown, LocateFixed, MapPin, Minus, Plus, Save, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LocationMap } from "@/components/designer/location-map";
import { Button } from "@/components/ui/button";
import { ProductMockup } from "@/components/product/product-mockup";
import type { CatalogProduct } from "@/lib/domain/catalog/types";
import { apiCoordinateFormats, type LocationProjectInput } from "@/lib/domain/design/project";
import { formatCoordinates, type CoordinateFormat } from "@/lib/domain/coordinates/format";

type PlaceResult = {
  providerId?: string;
  label: string;
  address: string | null;
  latitude: number;
  longitude: number;
};

type ProjectResponse = {
  id: string;
  productVariantId: string;
  name: string;
  latitude: number;
  longitude: number;
  coordinateFormat: CoordinateFormat;
  formattedCoordinates: string;
  placeProvider: string | null;
  placeProviderId: string | null;
  placeLabel: string | null;
  placeAddress: string | null;
  version: number;
};

type LocationDesignerProps = {
  catalog: CatalogProduct[];
  persistent: boolean;
  mapboxToken?: string;
  initialProjectId?: string;
};

const formatLabels: Record<CoordinateFormat, string> = {
  decimal_degrees: "Decimal degrees",
  degrees_decimal_minutes: "Degrees + decimal minutes",
  degrees_minutes_seconds: "Degrees, minutes + seconds",
  compact: "Compact",
  cardinal: "Cardinal directions",
  signed: "Signed coordinates",
};

const steps = ["Product", "Location", "Design", "Approve"];

export function LocationDesigner({ catalog, persistent, mapboxToken, initialProjectId }: LocationDesignerProps) {
  const variants = useMemo(
    () => catalog.flatMap((product) => product.variants.map((variant) => ({ product, variant }))),
    [catalog],
  );
  const [productVariantId, setProductVariantId] = useState(variants[0]?.variant.id ?? "");
  const [latitude, setLatitude] = useState(40.6694);
  const [longitude, setLongitude] = useState(-73.9624);
  const [coordinateFormat, setCoordinateFormat] = useState<CoordinateFormat>("cardinal");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [place, setPlace] = useState<PlaceResult | null>({
    label: "Brooklyn Botanic Garden",
    address: "990 Washington Ave, Brooklyn, NY",
    latitude: 40.6694,
    longitude: -73.9624,
  });
  const [searchState, setSearchState] = useState<"idle" | "loading" | "error">("idle");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "conflict">("idle");
  const [projectId, setProjectId] = useState(initialProjectId);
  const [projectVersion, setProjectVersion] = useState(1);
  const [resumeState, setResumeState] = useState<"idle" | "loading" | "error">(initialProjectId ? "loading" : "idle");
  const proximityRef = useRef({ latitude, longitude });

  const selected = variants.find(({ variant }) => variant.id === productVariantId) ?? variants[0];
  const formatted = formatCoordinates(latitude, longitude, coordinateFormat);

  useEffect(() => {
    proximityRef.current = { latitude, longitude };
  }, [latitude, longitude]);

  useEffect(() => {
    if (!initialProjectId) return;
    const controller = new AbortController();
    void fetch(`/api/v1/design-projects/${initialProjectId}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("PROJECT_NOT_FOUND");
        return response.json() as Promise<{ data: ProjectResponse }>;
      })
      .then(({ data }) => {
        setProductVariantId(data.productVariantId);
        setLatitude(data.latitude);
        setLongitude(data.longitude);
        setCoordinateFormat(data.coordinateFormat);
        setProjectVersion(data.version);
        setPlace(data.placeLabel ? {
          providerId: data.placeProviderId ?? "saved-location",
          label: data.placeLabel,
          address: data.placeAddress,
          latitude: data.latitude,
          longitude: data.longitude,
        } : null);
        setResumeState("idle");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setResumeState("error");
      });
    return () => controller.abort();
  }, [initialProjectId]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!mapboxToken || trimmed.length < 3) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchState("loading");
      const params = new URLSearchParams({
        q: trimmed,
        lat: proximityRef.current.latitude.toFixed(6),
        lng: proximityRef.current.longitude.toFixed(6),
      });
      void fetch(`/api/v1/locations/search?${params}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("SEARCH_FAILED");
          return response.json() as Promise<{ data: PlaceResult[] }>;
        })
        .then(({ data }) => {
          setResults(data);
          setSearchState("idle");
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setSearchState("error");
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, mapboxToken]);

  function changeSearchQuery(value: string) {
    setQuery(value);
    if (value.trim().length < 3) {
      setResults([]);
      setSearchState("idle");
    }
  }

  const reverseLookup = useCallback(async (nextLatitude: number, nextLongitude: number) => {
    setLatitude(nextLatitude);
    setLongitude(nextLongitude);
    setSaveState("idle");
    if (!mapboxToken) return;
    const params = new URLSearchParams({ lat: String(nextLatitude), lng: String(nextLongitude) });
    const response = await fetch(`/api/v1/locations/reverse?${params}`).catch(() => null);
    if (!response?.ok) return;
    const { data } = await response.json() as { data: PlaceResult | null };
    if (data) setPlace(data);
  }, [mapboxToken]);

  function choosePlace(result: PlaceResult) {
    setPlace(result);
    setLatitude(result.latitude);
    setLongitude(result.longitude);
    setQuery(result.label);
    setResults([]);
    setSaveState("idle");
  }

  function changeCoordinate(axis: "latitude" | "longitude", value: number) {
    if (!Number.isFinite(value)) return;
    if (axis === "latitude" && value >= -90 && value <= 90) setLatitude(value);
    if (axis === "longitude" && value >= -180 && value <= 180) setLongitude(value);
    setSaveState("idle");
  }

  function nudge(axis: "latitude" | "longitude", amount: number) {
    const nextLatitude = axis === "latitude" ? Math.max(-90, Math.min(90, latitude + amount)) : latitude;
    const nextLongitude = axis === "longitude" ? Math.max(-180, Math.min(180, longitude + amount)) : longitude;
    void reverseLookup(nextLatitude, nextLongitude);
  }

  async function saveProject() {
    if (!selected || !persistent || resumeState === "loading") return;
    setSaveState("saving");
    const payload: LocationProjectInput = {
      productVariantId: selected.variant.id,
      name: place?.label ?? "Meaningful location",
      latitude,
      longitude,
      coordinateFormat,
      placeProvider: mapboxToken && place ? "mapbox" : undefined,
      placeProviderId: mapboxToken && place ? place.providerId : undefined,
      placeLabel: place?.label,
      placeAddress: place?.address ?? undefined,
    };
    const response = await fetch(projectId ? `/api/v1/design-projects/${projectId}` : "/api/v1/design-projects", {
      method: projectId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(projectId ? { ...payload, expectedVersion: projectVersion } : payload),
    }).catch(() => null);
    if (!response) {
      setSaveState("error");
      return;
    }
    if (response.status === 409) {
      setSaveState("conflict");
      return;
    }
    if (!response.ok) {
      setSaveState("error");
      return;
    }
    const { data } = await response.json() as { data: ProjectResponse };
    const isNewProject = !projectId;
    setProjectId(data.id);
    setProjectVersion(data.version);
    if (isNewProject) {
      window.location.assign(`/design/${data.id}`);
      return;
    }
    window.history.replaceState({}, "", `/design/${data.id}`);
    setSaveState("saved");
  }

  if (!selected) {
    return <div className="designer-empty">No active product variants are available for this tenant.</div>;
  }

  return (
    <div className="designer-workspace sprint-two-designer">
      <ol className="designer-stepper" aria-label="Design progress">
        {steps.map((step, index) => (
          <li className={index <= 1 ? "is-active" : ""} key={step}>
            <span>{index < 1 ? <Check aria-hidden="true" /> : index + 1}</span>{step}
          </li>
        ))}
      </ol>
      {resumeState === "error" && (
        <div className="designer-banner designer-banner-error" role="alert">
          This saved design is unavailable in this browser session.
        </div>
      )}
      <div className="designer-main sprint-two-main">
        <section className="designer-form-card">
          <p className="eyebrow">Step 2 of 4</p>
          <h2>Where did it happen?</h2>

          <label htmlFor="product-variant">Product</label>
          <div className="select-field">
            <select
              id="product-variant"
              value={productVariantId}
              onChange={(event) => { setProductVariantId(event.target.value); setSaveState("idle"); }}
            >
              {variants.map(({ product, variant }) => (
                <option key={variant.id} value={variant.id}>{product.name} · {variant.name}</option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" />
          </div>
          <div className="selected-product-visual" aria-label={`${selected.product.name}, ${selected.variant.name}`}>
            <ProductMockup productSlug={selected.product.slug} productName={selected.product.name} preview={selected.variant.preview} mode="selection" />
            <div className="selected-product-visual-copy">
              <span>Selected piece</span>
              <strong>{selected.product.name}</strong>
              <small>{selected.variant.material?.name ?? selected.variant.name} · {selected.variant.engravingArea?.widthMm ?? "—"} × {selected.variant.engravingArea?.heightMm ?? "—"} mm engraving face</small>
            </div>
          </div>

          <label htmlFor="location-search">Search for an address or place</label>
          <div className="search-field">
            <Search aria-hidden="true" />
            <input
              autoComplete="off"
              id="location-search"
              placeholder={mapboxToken ? "Brooklyn Botanic Garden" : "Mapbox token required for search"}
              value={query}
              disabled={!mapboxToken}
              onChange={(event) => changeSearchQuery(event.target.value)}
            />
            {searchState === "loading" && <span className="field-status">Searching…</span>}
          </div>
          {searchState === "error" && <p className="field-error" role="alert">Search is temporarily unavailable. Manual coordinates still work.</p>}
          {results.length > 0 && (
            <div className="search-results" role="listbox" aria-label="Location search results">
              {results.map((result) => (
                <button key={result.providerId} type="button" onClick={() => choosePlace(result)}>
                  <MapPin aria-hidden="true" />
                  <span><strong>{result.label}</strong><small>{result.address}</small></span>
                </button>
              ))}
            </div>
          )}

          {place && (
            <div className="location-result selected-location">
              <MapPin aria-hidden="true" />
              <span><strong>{place.label}</strong><small>{place.address ?? "Exact pin selected"}</small></span>
            </div>
          )}

          <fieldset className="manual-coordinate-fieldset">
            <legend>Exact coordinates</legend>
            <div className="coordinate-input-grid">
              <label>Latitude
                <input
                  type="number"
                  inputMode="decimal"
                  min="-90"
                  max="90"
                  step="0.000001"
                  value={latitude}
                  onChange={(event) => changeCoordinate("latitude", event.target.valueAsNumber)}
                  onBlur={() => void reverseLookup(latitude, longitude)}
                />
              </label>
              <div className="nudge-controls" aria-label="Nudge latitude">
                <button type="button" onClick={() => nudge("latitude", -0.0001)} aria-label="Decrease latitude"><Minus /></button>
                <button type="button" onClick={() => nudge("latitude", 0.0001)} aria-label="Increase latitude"><Plus /></button>
              </div>
              <label>Longitude
                <input
                  type="number"
                  inputMode="decimal"
                  min="-180"
                  max="180"
                  step="0.000001"
                  value={longitude}
                  onChange={(event) => changeCoordinate("longitude", event.target.valueAsNumber)}
                  onBlur={() => void reverseLookup(latitude, longitude)}
                />
              </label>
              <div className="nudge-controls" aria-label="Nudge longitude">
                <button type="button" onClick={() => nudge("longitude", -0.0001)} aria-label="Decrease longitude"><Minus /></button>
                <button type="button" onClick={() => nudge("longitude", 0.0001)} aria-label="Increase longitude"><Plus /></button>
              </div>
            </div>
          </fieldset>

          <label htmlFor="coordinate-format">Engraving format</label>
          <div className="select-field">
            <select
              id="coordinate-format"
              value={coordinateFormat}
              onChange={(event) => { setCoordinateFormat(event.target.value as CoordinateFormat); setSaveState("idle"); }}
            >
              {apiCoordinateFormats.map((format) => <option key={format} value={format}>{formatLabels[format]}</option>)}
            </select>
            <ChevronDown aria-hidden="true" />
          </div>
          <output className="formatted-coordinate-output" htmlFor="coordinate-format">
            <LocateFixed aria-hidden="true" /><span>Engraving preview<strong>{formatted}</strong></span>
          </output>

          <Button type="button" size="lg" disabled={!persistent || saveState === "saving" || resumeState === "loading"} onClick={saveProject}>
            <Save aria-hidden="true" />
            {saveState === "saving" ? "Saving…" : projectId ? "Save location" : "Save and continue"}
          </Button>
          {!persistent && <p className="scaffold-note">Preview mode: connect PostgreSQL and seed the tenant to enable durable guest saves.</p>}
          {saveState === "saved" && <p className="save-success" role="status">Saved. This browser can safely resume the design.</p>}
          {saveState === "conflict" && <p className="field-error" role="alert">This design changed in another tab. Refresh before saving again.</p>}
          {saveState === "error" && <p className="field-error" role="alert">The design could not be saved. Your current inputs are still visible.</p>}
        </section>
        <div className="designer-map-panel">
          <LocationMap
            token={mapboxToken}
            coordinates={{ latitude, longitude }}
            onCoordinateCommit={({ latitude: nextLat, longitude: nextLng }) => void reverseLookup(nextLat, nextLng)}
          />
          <div className="map-coordinate-card">
            <span>Exact point</span>
            <strong>{latitude.toFixed(6)}, {longitude.toFixed(6)}</strong>
            <small>{selected.product.name} · {selected.variant.name} · {selected.variant.engravingArea?.widthMm ?? "—"} × {selected.variant.engravingArea?.heightMm ?? "—"} mm</small>
          </div>
        </div>
      </div>
    </div>
  );
}
