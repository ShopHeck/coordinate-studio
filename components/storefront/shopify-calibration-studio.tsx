"use client";

import {
  Check,
  CheckCircle2,
  CircleAlert,
  Eye,
  LoaderCircle,
  LockKeyhole,
  Ruler,
  Save,
  ScanLine,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { CatalogRenderTransform } from "@/lib/domain/catalog/render-profile";

type CalibrationWorkspace = {
  materials: Array<{ id: string; name: string; code: string }>;
  templates: Array<{ id: string; name: string; slug: string; version: number }>;
  products: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    lastSyncedAt: string;
    templateIds: string[];
    readiness: {
      ready: boolean;
      gates: Array<{ code: string; label: string; ready: boolean; variantId?: string }>;
    };
    variants: Array<{
      id: string;
      name: string;
      sku: string;
      color: string | null;
      size: string | null;
      materialId: string | null;
      engravingArea: {
        id: string;
        name: string;
        widthMm: number;
        heightMm: number;
        marginTopMm: number;
        marginRightMm: number;
        marginBottomMm: number;
        marginLeftMm: number;
      } | null;
      mediaAssets: Array<{
        id: string;
        imageUrl: string;
        checksum: string;
        widthPx: number | null;
        heightPx: number | null;
        altText: string | null;
        version: number;
      }>;
      profile: {
        id: string;
        storefrontMediaAssetId: string;
        version: number;
        status: string;
        transform: CatalogRenderTransform | null;
        calibrationNotes: string | null;
        approvedAt: string | null;
        updatedAt: string;
      } | null;
      approved: boolean;
    }>;
  }>;
};

const defaultTransform: CatalogRenderTransform = {
  schemaVersion: 1,
  imageFit: "contain",
  overlay: {
    leftPercent: 20,
    topPercent: 42,
    widthPercent: 60,
    heightPercent: 16,
    rotateDeg: 0,
  },
};

const defaultArea = {
  name: "Primary",
  widthMm: 40,
  heightMm: 15,
  marginTopMm: 1,
  marginRightMm: 1,
  marginBottomMm: 1,
  marginLeftMm: 1,
};

async function responsePayload(response: Response) {
  return response.json() as Promise<{
    data?: unknown;
    error?: { code?: string; details?: unknown };
  }>;
}

function calibrationMessage(code?: string) {
  if (code === "STOREFRONT_CALIBRATION_CONFLICT") {
    return "This calibration changed in another session. Reloaded the latest version; review it before saving.";
  }
  if (code === "STOREFRONT_CALIBRATION_INCOMPLETE") {
    return "Save a material, physical engraving area, template, and bounded preview before approval.";
  }
  if (code === "STOREFRONT_PUBLICATION_NOT_READY") {
    return "Every active variant must pass the readiness checks before publication.";
  }
  return "The calibration change could not be saved. Review the fields and try again.";
}

function VariantCalibrationCard({
  variant,
  productTemplateIds,
  materials,
  templates,
  onChanged,
}: {
  variant: CalibrationWorkspace["products"][number]["variants"][number];
  productTemplateIds: string[];
  materials: CalibrationWorkspace["materials"];
  templates: CalibrationWorkspace["templates"];
  onChanged: (message: string) => Promise<void>;
}) {
  const [materialId, setMaterialId] = useState(variant.materialId ?? "");
  const [mediaAssetId, setMediaAssetId] = useState(
    variant.profile?.storefrontMediaAssetId ?? variant.mediaAssets[0]?.id ?? "",
  );
  const [templateIds, setTemplateIds] = useState<string[]>(productTemplateIds);
  const [area, setArea] = useState(variant.engravingArea ?? defaultArea);
  const [transform, setTransform] = useState(variant.profile?.transform ?? defaultTransform);
  const [notes, setNotes] = useState(variant.profile?.calibrationNotes ?? "");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"save" | "approve" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asset = variant.mediaAssets.find((item) => item.id === mediaAssetId) ?? variant.mediaAssets[0];
  const canSave = Boolean(variant.profile && asset && materialId && templateIds.length > 0);
  const canApprove = Boolean(
    variant.profile
    && variant.profile.status === "DRAFT"
    && variant.profile.transform
    && !dirty,
  );

  function updateArea(field: keyof typeof defaultArea, value: string) {
    setDirty(true);
    setArea((current) => ({
      ...current,
      [field]: field === "name" ? value : Number(value),
    }));
  }

  function updateOverlay(
    field: keyof CatalogRenderTransform["overlay"],
    value: string,
  ) {
    setDirty(true);
    setTransform((current) => ({
      ...current,
      overlay: { ...current.overlay, [field]: Number(value) },
    }));
  }

  function nudgeOverlay(axis: "x" | "y", delta: number) {
    setDirty(true);
    setTransform((current) => {
      const overlay = current.overlay;
      const field = axis === "x" ? "leftPercent" : "topPercent";
      const extent = axis === "x" ? overlay.widthPercent : overlay.heightPercent;
      const next = Math.min(100 - extent, Math.max(0, overlay[field] + delta));
      return {
        ...current,
        overlay: { ...overlay, [field]: Math.round(next * 10) / 10 },
      };
    });
  }

  function toggleTemplate(templateId: string) {
    setDirty(true);
    setTemplateIds((current) => current.includes(templateId)
      ? current.filter((id) => id !== templateId)
      : [...current, templateId]);
  }

  async function save() {
    if (!variant.profile || !canSave) return;
    setBusy("save");
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/storefront/render-profiles/${variant.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            profileId: variant.profile.id,
            expectedUpdatedAt: variant.profile.updatedAt,
            storefrontMediaAssetId: asset!.id,
            materialId,
            templateIds,
            engravingArea: area,
            transform,
            calibrationNotes: notes.trim() || null,
          }),
        },
      );
      const payload = await responsePayload(response);
      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.code ?? "STOREFRONT_CALIBRATION_FAILED");
      }
      setDirty(false);
      await onChanged(`${variant.name} calibration saved as a reviewable draft.`);
    } catch (caught) {
      setError(calibrationMessage(caught instanceof Error ? caught.message : undefined));
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    if (!variant.profile || !canApprove) return;
    setBusy("approve");
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/storefront/render-profiles/${variant.id}/approve`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            profileId: variant.profile.id,
            expectedUpdatedAt: variant.profile.updatedAt,
          }),
        },
      );
      const payload = await responsePayload(response);
      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.code ?? "STOREFRONT_CALIBRATION_FAILED");
      }
      await onChanged(`${variant.name} render profile approved.`);
    } catch (caught) {
      setError(calibrationMessage(caught instanceof Error ? caught.message : undefined));
    } finally {
      setBusy(null);
    }
  }

  if (!variant.profile || !asset) {
    return (
      <article className="calibration-variant is-blocked">
        <CircleAlert aria-hidden="true" />
        <div>
          <h4>{variant.name}</h4>
          <p>The immutable source image is not ready. Retry the Shopify import before calibration.</p>
        </div>
      </article>
    );
  }

  const overlay = transform.overlay;
  return (
    <article className="calibration-variant">
      <header>
        <div>
          <span className="calibration-variant-code">{variant.sku}</span>
          <h4>{variant.name}</h4>
          <p>{variant.color ?? "Default color"}{variant.size ? ` · ${variant.size}` : ""}</p>
        </div>
        <span className={variant.approved ? "calibration-state is-approved" : "calibration-state"}>
          {variant.approved ? <CheckCircle2 aria-hidden="true" /> : <ScanLine aria-hidden="true" />}
          {variant.approved ? "Approved render" : "Draft calibration"}
        </span>
      </header>

      <div className="calibration-bench">
        <section className="calibration-preview" aria-label={`${variant.name} calibrated product preview`}>
          <div
            className="calibration-image-stage"
            style={{ aspectRatio: asset.widthPx && asset.heightPx ? `${asset.widthPx} / ${asset.heightPx}` : "4 / 3" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={`is-${transform.imageFit}`} src={asset.imageUrl} alt={asset.altText ?? variant.name} />
            <div
              className="calibration-registration"
              style={{
                left: `${overlay.leftPercent}%`,
                top: `${overlay.topPercent}%`,
                width: `${overlay.widthPercent}%`,
                height: `${overlay.heightPercent}%`,
                transform: `rotate(${overlay.rotateDeg}deg)`,
              }}
            >
              <span>40.6694° N · 73.9624° W</span>
            </div>
          </div>
          <div className="calibration-preview-meta">
            <span><Eye aria-hidden="true" /> Immutable Shopify render v{asset.version}</span>
            <code>{asset.checksum.slice(0, 12)}…</code>
          </div>
        </section>

        <div className="calibration-controls">
          <fieldset>
            <legend>Source and material</legend>
            <label>
              Source image
              <select
                value={mediaAssetId}
                onChange={(event) => {
                  setDirty(true);
                  setMediaAssetId(event.target.value);
                }}
              >
                {variant.mediaAssets.map((item) => (
                  <option key={item.id} value={item.id}>Immutable render v{item.version}</option>
                ))}
              </select>
            </label>
            <label>
              Physical material
              <select
                value={materialId}
                onChange={(event) => {
                  setDirty(true);
                  setMaterialId(event.target.value);
                }}
              >
                <option value="">Choose material</option>
                {materials.map((material) => (
                  <option key={material.id} value={material.id}>{material.name}</option>
                ))}
              </select>
            </label>
          </fieldset>

          <fieldset>
            <legend>Physical engraving area</legend>
            <div className="calibration-field-grid">
              <label>Width <span><input type="number" min="0.1" max="1000" step="0.1" value={area.widthMm} onChange={(event) => updateArea("widthMm", event.target.value)} /> mm</span></label>
              <label>Height <span><input type="number" min="0.1" max="1000" step="0.1" value={area.heightMm} onChange={(event) => updateArea("heightMm", event.target.value)} /> mm</span></label>
              <label>Top margin <span><input type="number" min="0" max="1000" step="0.1" value={area.marginTopMm} onChange={(event) => updateArea("marginTopMm", event.target.value)} /> mm</span></label>
              <label>Right margin <span><input type="number" min="0" max="1000" step="0.1" value={area.marginRightMm} onChange={(event) => updateArea("marginRightMm", event.target.value)} /> mm</span></label>
              <label>Bottom margin <span><input type="number" min="0" max="1000" step="0.1" value={area.marginBottomMm} onChange={(event) => updateArea("marginBottomMm", event.target.value)} /> mm</span></label>
              <label>Left margin <span><input type="number" min="0" max="1000" step="0.1" value={area.marginLeftMm} onChange={(event) => updateArea("marginLeftMm", event.target.value)} /> mm</span></label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Preview registration</legend>
            <div className="calibration-nudge" role="group" aria-label="Fine alignment controls">
              <span>Fine alignment</span>
              <Button type="button" variant="outline" onClick={() => nudgeOverlay("y", -0.5)} aria-label="Move engraving up">↑</Button>
              <Button type="button" variant="outline" onClick={() => nudgeOverlay("x", -0.5)} aria-label="Move engraving left">←</Button>
              <Button type="button" variant="outline" onClick={() => nudgeOverlay("x", 0.5)} aria-label="Move engraving right">→</Button>
              <Button type="button" variant="outline" onClick={() => nudgeOverlay("y", 0.5)} aria-label="Move engraving down">↓</Button>
            </div>
            <label className="calibration-slider">Horizontal position <input type="range" min="0" max={100 - overlay.widthPercent} step="0.1" value={overlay.leftPercent} onChange={(event) => updateOverlay("leftPercent", event.target.value)} /><output>{overlay.leftPercent.toFixed(1)}%</output></label>
            <label className="calibration-slider">Vertical position <input type="range" min="0" max={100 - overlay.heightPercent} step="0.1" value={overlay.topPercent} onChange={(event) => updateOverlay("topPercent", event.target.value)} /><output>{overlay.topPercent.toFixed(1)}%</output></label>
            <label className="calibration-slider">Overlay width <input type="range" min="1" max={100 - overlay.leftPercent} step="0.1" value={overlay.widthPercent} onChange={(event) => updateOverlay("widthPercent", event.target.value)} /><output>{overlay.widthPercent.toFixed(1)}%</output></label>
            <label className="calibration-slider">Overlay height <input type="range" min="1" max={100 - overlay.topPercent} step="0.1" value={overlay.heightPercent} onChange={(event) => updateOverlay("heightPercent", event.target.value)} /><output>{overlay.heightPercent.toFixed(1)}%</output></label>
            <label className="calibration-slider">Rotation <input type="range" min="-30" max="30" step="0.5" value={overlay.rotateDeg} onChange={(event) => updateOverlay("rotateDeg", event.target.value)} /><output>{overlay.rotateDeg.toFixed(1)}°</output></label>
          </fieldset>

          <fieldset>
            <legend>Allowed design templates</legend>
            <div className="calibration-template-grid">
              {templates.map((template) => (
                <label key={template.id}>
                  <input type="checkbox" checked={templateIds.includes(template.id)} onChange={() => toggleTemplate(template.id)} />
                  <span><strong>{template.name}</strong><small>Version {template.version}</small></span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="calibration-notes">
            Calibration notes
            <textarea
              value={notes}
              maxLength={500}
              onChange={(event) => {
                setDirty(true);
                setNotes(event.target.value);
              }}
              placeholder="Record the physical surface or alignment reference used during approval."
            />
          </label>
        </div>
      </div>

      {error && <p className="calibration-error" role="alert">{error}</p>}
      <footer>
        <span>{dirty ? "Unsaved calibration changes" : `Render profile v${variant.profile.version} · ${variant.profile.status.toLowerCase()}`}</span>
        <div>
          <Button variant="outline" disabled={!canSave || busy !== null} onClick={() => void save()}>
            {busy === "save" ? <LoaderCircle className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
            Save calibration
          </Button>
          <Button disabled={!canApprove || busy !== null} onClick={() => void approve()}>
            {busy === "approve" ? <LoaderCircle className="spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
            Approve render
          </Button>
        </div>
      </footer>
    </article>
  );
}

export function ShopifyCalibrationStudio({
  initialWorkspace,
}: {
  initialWorkspace: CalibrationWorkspace;
}) {
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const [message, setMessage] = useState<string | null>(null);
  const [publicationBusy, setPublicationBusy] = useState<string | null>(null);

  async function refresh(message?: string) {
    const response = await fetch("/api/v1/storefront/calibration", { cache: "no-store" });
    const payload = await response.json() as { data?: CalibrationWorkspace };
    if (!response.ok || !payload.data) throw new Error("CALIBRATION_REFRESH_FAILED");
    setWorkspace(payload.data);
    if (message) setMessage(message);
  }

  async function publication(productId: string, action: "publish" | "unpublish") {
    setPublicationBusy(productId);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/storefront/products/${productId}/publication`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = await responsePayload(response);
      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.code ?? "STOREFRONT_PUBLICATION_FAILED");
      }
      await refresh(action === "publish"
        ? "Product published to the Coordinate Studio customer catalog."
        : "Product unpublished. Existing approved order snapshots remain unchanged.");
    } catch (caught) {
      setMessage(calibrationMessage(caught instanceof Error ? caught.message : undefined));
    } finally {
      setPublicationBusy(null);
    }
  }

  if (workspace.products.length === 0) {
    return (
      <section className="operator-section calibration-empty">
        <Ruler aria-hidden="true" />
        <div>
          <p className="eyebrow">Calibration bench</p>
          <h2>Import a Shopify product to begin.</h2>
          <p>The source image remains immutable. Calibration adds only a bounded engraving overlay and physical production geometry.</p>
        </div>
      </section>
    );
  }

  const readyProducts = workspace.products.filter((product) => product.readiness.ready).length;
  return (
    <section className="calibration-studio" aria-labelledby="calibration-studio-title">
      <header className="calibration-studio-header">
        <div>
          <p className="eyebrow">Calibration bench</p>
          <h2 id="calibration-studio-title">Register the engraving to the real product.</h2>
          <p>Physical dimensions control production. The brass registration frame controls preview placement. Approval freezes both against one immutable Shopify source image.</p>
        </div>
        <div className="calibration-summary">
          <span><strong>{readyProducts}</strong><small>ready to publish</small></span>
          <span><strong>{workspace.products.length - readyProducts}</strong><small>in calibration</small></span>
        </div>
      </header>
      {message && <p className="storefront-inline-message" role="status">{message}</p>}

      <div className="calibration-product-stack">
        {workspace.products.map((product) => (
          <section className="calibration-product" key={product.id}>
            <header>
              <div>
                <span className="calibration-product-kicker">{product.status} · synced {new Date(product.lastSyncedAt).toLocaleDateString()}</span>
                <h3>{product.name}</h3>
              </div>
              <div className="calibration-publication">
                <span className={product.readiness.ready ? "calibration-state is-approved" : "calibration-state"}>
                  {product.readiness.ready ? <CheckCircle2 aria-hidden="true" /> : <LockKeyhole aria-hidden="true" />}
                  {product.readiness.ready ? "Publication gates passed" : "Publication locked"}
                </span>
                <Button
                  variant={product.status === "ACTIVE" ? "outline" : "default"}
                  disabled={publicationBusy !== null || (product.status !== "ACTIVE" && !product.readiness.ready)}
                  onClick={() => void publication(product.id, product.status === "ACTIVE" ? "unpublish" : "publish")}
                >
                  {publicationBusy === product.id && <LoaderCircle className="spin" aria-hidden="true" />}
                  {product.status === "ACTIVE" ? "Unpublish" : "Publish product"}
                </Button>
              </div>
            </header>

            <div className="calibration-gates" aria-label={`${product.name} publication readiness`}>
              {product.readiness.gates.map((gate, index) => (
                <span className={gate.ready ? "is-ready" : ""} key={`${gate.code}-${gate.variantId ?? index}`}>
                  {gate.ready ? <Check aria-hidden="true" /> : <span aria-hidden="true">·</span>}
                  {gate.label}
                </span>
              ))}
            </div>

            <div className="calibration-variant-stack">
              {product.variants.map((variant) => (
                <VariantCalibrationCard
                  key={`${variant.id}:${variant.profile?.id ?? "missing"}:${variant.profile?.updatedAt ?? "none"}`}
                  variant={variant}
                  productTemplateIds={product.templateIds}
                  materials={workspace.materials}
                  templates={workspace.templates}
                  onChanged={refresh}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
