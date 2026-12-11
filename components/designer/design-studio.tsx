"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Archive, Check, CheckCircle2, Copy, LockKeyhole, Save, ShieldCheck, ShoppingBag, TriangleAlert, UserRound } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ProductMockup } from "@/components/product/product-mockup";
import type { CatalogDesignTemplate, CatalogProduct } from "@/lib/domain/catalog/types";
import { useGlyphFont } from "@/components/designer/use-glyph-font";
import { layoutDesignDocument } from "@/lib/domain/design/layout";
import {
  defaultPersonalization,
  isStudioCanvasState,
  type Personalization,
} from "@/lib/domain/design/studio";
import { builtinTemplateDefinition, templateFieldKeys } from "@/lib/domain/design/template-definition";
import type { CoordinateFormat } from "@/lib/domain/coordinates/format";

const fontOptions: Array<{ value: Personalization["fontFamily"]; label: string }> = [
  { value: "serif", label: "Keepsake serif" },
  { value: "sans", label: "Modern sans" },
  { value: "condensed", label: "Condensed" },
];

const DesignCanvas = dynamic(() => import("@/components/designer/design-canvas"), {
  ssr: false,
  loading: () => <div className="canvas-loading">Preparing the engraving preview…</div>,
});

type ProjectResponse = {
  id: string;
  productVariantId: string;
  templateId: string | null;
  name: string;
  status: "DRAFT" | "READY_FOR_APPROVAL" | "APPROVED" | "ORDERED" | "ARCHIVED";
  latitude: number;
  longitude: number;
  coordinateFormat: CoordinateFormat;
  formattedCoordinates: string;
  placeLabel: string | null;
  placeAddress: string | null;
  canvasState: unknown;
  version: number;
  approvedVersion: number | null;
  approvedAt: string | null;
  ownerUserId: string | null;
};

type SessionState = { configured: boolean; authenticated: boolean; email: string | null };
type SaveState = "idle" | "saving" | "saved" | "error" | "conflict";

export function DesignStudio({
  projectId,
  catalog,
  templates,
}: {
  projectId: string;
  catalog: CatalogProduct[];
  templates: CatalogDesignTemplate[];
}) {
  const [project, setProject] = useState<ProjectResponse | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [personalization, setPersonalization] = useState<Personalization | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [dirty, setDirty] = useState(false);
  const [session, setSession] = useState<SessionState>({ configured: false, authenticated: false, email: null });
  const [approvalChecks, setApprovalChecks] = useState({ spelling: false, location: false, production: false });
  const [actionState, setActionState] = useState<"idle" | "approving" | "adding" | "duplicating" | "claiming" | "archiving" | "confirm-archive" | "error">("idle");

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      fetch(`/api/v1/design-projects/${projectId}`, { signal: controller.signal }),
      fetch("/api/v1/auth/session", { signal: controller.signal }),
    ]).then(async ([projectResponse, sessionResponse]) => {
      if (!projectResponse.ok) throw new Error("PROJECT_NOT_FOUND");
      const nextProject = (await projectResponse.json() as { data: ProjectResponse }).data;
      const nextSession = (await sessionResponse.json() as { data: SessionState }).data;
      const compatibleTemplates = templates.filter((template) => {
        const product = catalog.find((candidate) => candidate.variants.some((variant) => variant.id === nextProject.productVariantId));
        return product ? template.productIds.includes(product.id) : false;
      });
      const fallbackTemplate = compatibleTemplates[0] ?? templates[0];
      if (!fallbackTemplate) throw new Error("TEMPLATE_NOT_FOUND");
      setProject(nextProject);
      setPersonalization(
        isStudioCanvasState(nextProject.canvasState)
          ? nextProject.canvasState.personalization
          : defaultPersonalization(fallbackTemplate.id),
      );
      setSession(nextSession);
      setDirty(false);
      setLoadState("ready");
    }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setLoadState("error");
    });
    return () => controller.abort();
  }, [catalog, projectId, templates]);

  const selected = (() => {
    if (!project) return null;
    for (const product of catalog) {
      const variant = product.variants.find((candidate) => candidate.id === project.productVariantId);
      if (variant) return { product, variant };
    }
    return null;
  })();
  const compatibleTemplates = selected
    ? templates.filter((template) => template.productIds.includes(selected.product.id))
    : [];
  const selectedTemplate = compatibleTemplates.find((template) => template.id === personalization?.templateId) ?? compatibleTemplates[0];
  const definition = selectedTemplate?.definition ?? builtinTemplateDefinition("minimal-coordinates");
  const font = useGlyphFont(personalization?.fontFamily ?? "serif");
  const document = project && personalization && selected?.variant.engravingArea && font
    ? layoutDesignDocument({
        font,
        template: definition,
        personalization,
        engravingArea: selected.variant.engravingArea,
        formattedCoordinates: project.formattedCoordinates,
        placeLabel: project.placeLabel,
      })
    : null;
  const locked = project?.status === "APPROVED" || project?.status === "ORDERED" || project?.status === "ARCHIVED";
  const allApproved = approvalChecks.spelling && approvalChecks.location && approvalChecks.production;

  function updatePersonalization(patch: Partial<Personalization>) {
    setPersonalization((current) => current ? { ...current, ...patch } : current);
    setDirty(true);
    setSaveState("idle");
    setApprovalChecks({ spelling: false, location: false, production: false });
  }

  async function saveDesign() {
    if (!project || !personalization || locked) return;
    setSaveState("saving");
    const response = await fetch(`/api/v1/design-projects/${project.id}/design`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...personalization, expectedVersion: project.version }),
    }).catch(() => null);
    if (!response) return setSaveState("error");
    if (response.status === 409) return setSaveState("conflict");
    if (!response.ok) return setSaveState("error");
    const nextProject = (await response.json() as { data: ProjectResponse }).data;
    setProject(nextProject);
    setDirty(false);
    setSaveState("saved");
  }

  async function approveDesign() {
    if (!project || dirty || !allApproved || !document?.fitsSafeArea || locked) return;
    setActionState("approving");
    const response = await fetch(`/api/v1/design-projects/${project.id}/approve`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        expectedVersion: project.version,
        confirmSpelling: true,
        confirmLocation: true,
        confirmProduction: true,
      }),
    }).catch(() => null);
    if (!response?.ok) return setActionState("error");
    setProject((await response.json() as { data: ProjectResponse }).data);
    setActionState("idle");
  }

  async function duplicateDesign() {
    if (!project || dirty) return;
    setActionState("duplicating");
    const response = await fetch(`/api/v1/design-projects/${project.id}/duplicate`, { method: "POST" }).catch(() => null);
    if (!response?.ok) return setActionState("error");
    const duplicate = (await response.json() as { data: ProjectResponse }).data;
    window.location.assign(`/design/${duplicate.id}`);
  }

  async function addToCart() {
    if (!project || project.status !== "APPROVED") return;
    setActionState("adding");
    const response = await fetch("/api/v1/cart/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ designProjectId: project.id }),
    }).catch(() => null);
    if (!response?.ok) return setActionState("error");
    window.location.assign("/cart");
  }

  async function claimDesign() {
    if (!project || !session.authenticated) return;
    setActionState("claiming");
    const response = await fetch(`/api/v1/design-projects/${project.id}/claim`, { method: "POST" }).catch(() => null);
    if (!response?.ok) return setActionState("error");
    setProject((await response.json() as { data: ProjectResponse }).data);
    setActionState("idle");
  }

  async function archiveDesign() {
    if (!project) return;
    setActionState("archiving");
    const response = await fetch(`/api/v1/design-projects/${project.id}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: project.version }),
    }).catch(() => null);
    if (!response?.ok) return setActionState("error");
    window.location.assign("/account/designs");
  }

  if (loadState === "loading" || (loadState !== "error" && project && personalization && selected?.variant.engravingArea && !font)) return <div className="studio-loading" role="status">Loading your saved design…</div>;
  if (loadState === "error" || !project || !personalization || !selected || !selectedTemplate || !document) {
    return <div className="designer-banner designer-banner-error" role="alert">This design is unavailable in the current browser or account session.</div>;
  }

  return (
    <div className="designer-workspace sprint-three-studio">
      <ol className="designer-stepper" aria-label="Design progress">
        {["Product", "Location", "Design", "Approve"].map((step, index) => (
          <li className={index <= (project.status === "APPROVED" ? 3 : 2) ? "is-active" : ""} key={step}>
            <span>{index < 2 || project.status === "APPROVED" && index === 3 ? <Check aria-hidden="true" /> : index + 1}</span>{step}
          </li>
        ))}
      </ol>

      {project.status === "APPROVED" && (
        <div className="approved-banner" role="status">
          <ShieldCheck aria-hidden="true" />
          <span><strong>Approved design locked</strong>Version {project.approvedVersion} is preserved for checkout and production.</span>
        </div>
      )}

      <div className="studio-grid">
        <aside className="studio-controls">
          <div className="studio-section-heading">
            <p className="eyebrow">Step 3 of 4</p>
            <h2>Shape the engraving.</h2>
            <p>{selected.product.name} · {selected.variant.name}<br />{project.placeLabel ?? "Selected location"}</p>
          </div>

          <fieldset disabled={locked}>
            <legend>Choose a template</legend>
            <div className="template-choice-grid">
              {compatibleTemplates.map((template, index) => (
                <button
                  className={template.id === personalization.templateId ? "is-selected" : ""}
                  key={template.id}
                  type="button"
                  onClick={() => updatePersonalization({
                    templateId: template.id,
                    ...(template.definition.fonts.includes(personalization.fontFamily)
                      ? {}
                      : { fontFamily: template.definition.defaultFont }),
                  })}
                  aria-pressed={template.id === personalization.templateId}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{template.name}</strong>
                  <small>{template.description}</small>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="personalization-fields" disabled={locked}>
            <legend>Personalize</legend>
            {templateFieldKeys(definition).map((field) => {
              const rule = definition.fields[field];
              if (!rule) return null;
              const id = `personalization-${field}`;
              return (
                <label htmlFor={id} key={field}>{rule.label}{rule.required ? "" : " (optional)"}
                  <input
                    id={id}
                    maxLength={rule.maxLength}
                    required={rule.required}
                    value={personalization[field]}
                    onChange={(event) => updatePersonalization({ [field]: event.target.value })}
                  />
                </label>
              );
            })}
            <div className="personalization-row">
              <label htmlFor="font-family">Typeface
                <select id="font-family" value={personalization.fontFamily} onChange={(event) => updatePersonalization({ fontFamily: event.target.value as Personalization["fontFamily"] })}>
                  {fontOptions.filter((option) => definition.fonts.includes(option.value)).map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label htmlFor="alignment">Alignment
                <select id="alignment" value={personalization.alignment} onChange={(event) => updatePersonalization({ alignment: event.target.value as Personalization["alignment"] })}>
                  <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                </select>
              </label>
            </div>
            <label htmlFor="font-scale">Text size <output>{Math.round(personalization.fontScale * 100)}%</output>
              <input id="font-scale" type="range" min="0.75" max="1.25" step="0.05" value={personalization.fontScale} onChange={(event) => updatePersonalization({ fontScale: event.target.valueAsNumber })} />
            </label>
            <label htmlFor="letter-spacing">Letter spacing <output>{personalization.letterSpacingMm.toFixed(2)} mm</output>
              <input id="letter-spacing" type="range" min="-0.1" max="0.5" step="0.02" value={personalization.letterSpacingMm} onChange={(event) => updatePersonalization({ letterSpacingMm: event.target.valueAsNumber })} />
            </label>
          </fieldset>

          {!locked && (
            <Button type="button" size="lg" disabled={saveState === "saving"} onClick={saveDesign}>
              <Save aria-hidden="true" />{saveState === "saving" ? "Saving…" : "Save design"}
            </Button>
          )}
          {saveState === "saved" && <p className="save-success" role="status">Saved as version {project.version}.</p>}
          {saveState === "conflict" && <p className="field-error" role="alert">This design changed in another tab. Refresh before saving.</p>}
          {saveState === "error" && <p className="field-error" role="alert">The design could not be saved. Your preview is still visible.</p>}
        </aside>

        <section className="studio-preview-panel" aria-labelledby="engraving-preview-title">
          <div className="preview-heading-row">
            <div><p className="eyebrow">Production preview</p><h2 id="engraving-preview-title">Inside the safe area.</h2></div>
            <span className={document.fitsSafeArea ? "fit-status is-safe" : "fit-status is-warning"}>
              {document.fitsSafeArea ? <CheckCircle2 aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
              {document.fitsSafeArea ? "Safe to engrave" : `${document.warnings.length} issue${document.warnings.length === 1 ? "" : "s"}`}
            </span>
          </div>
          <div className="product-proof-shell">
            <div className="proof-caption"><span>{selected.variant.engravingArea?.widthMm} × {selected.variant.engravingArea?.heightMm} mm</span><span>Dashed line = safe margin</span></div>
            <ProductMockup productSlug={selected.product.slug} productName={selected.product.name} preview={selected.variant.preview} mode="production" showDefaultEngraving={false}>
              {font && <DesignCanvas document={document} font={font} />}
            </ProductMockup>
          </div>

          {document.warnings.length > 0 ? (
            <div className="safe-area-warning" role="alert">
              <TriangleAlert aria-hidden="true" /><div><strong>Adjust before approval</strong>
              <ul>{document.warnings.map((warning) => <li key={`${warning.code}-${warning.elementId ?? warning.message}`}>{warning.message}</li>)}</ul></div>
            </div>
          ) : (
            <div className="safe-area-pass"><CheckCircle2 aria-hidden="true" /><span><strong>Geometry checked</strong>Every element sits inside the product’s production margin.</span></div>
          )}

          {project.status !== "APPROVED" && project.status !== "ARCHIVED" && (
            <fieldset className="approval-checklist">
              <legend>Approve this exact version</legend>
              <label><input type="checkbox" checked={approvalChecks.spelling} onChange={(event) => setApprovalChecks((value) => ({ ...value, spelling: event.target.checked }))} />I checked every name, date, and message.</label>
              <label><input type="checkbox" checked={approvalChecks.location} onChange={(event) => setApprovalChecks((value) => ({ ...value, location: event.target.checked }))} />I confirmed the place and coordinates.</label>
              <label><input type="checkbox" checked={approvalChecks.production} onChange={(event) => setApprovalChecks((value) => ({ ...value, production: event.target.checked }))} />I approve this layout for engraving.</label>
              <Button type="button" size="lg" disabled={dirty || !allApproved || !document.fitsSafeArea || project.status !== "READY_FOR_APPROVAL" || actionState === "approving"} onClick={approveDesign}>
                <LockKeyhole aria-hidden="true" />{actionState === "approving" ? "Locking…" : `Approve version ${project.version + 1}`}
              </Button>
              {dirty
                ? <p>Save these preview changes before approval.</p>
                : project.status !== "READY_FOR_APPROVAL" && <p>Save a warning-free design before approval.</p>}
            </fieldset>
          )}

          <div className="project-actions">
            {project.status === "APPROVED" && (
              <Button type="button" onClick={addToCart} disabled={actionState === "adding"}>
                <ShoppingBag aria-hidden="true" />{actionState === "adding" ? "Adding…" : "Add approved design to cart"}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={duplicateDesign} disabled={dirty || actionState === "duplicating"}><Copy aria-hidden="true" />{actionState === "duplicating" ? "Duplicating…" : "Duplicate"}</Button>
            {project.ownerUserId ? (
              <span className="claimed-status"><UserRound aria-hidden="true" />Saved to {session.email ?? "your account"}</span>
            ) : session.authenticated ? (
              <Button type="button" variant="outline" onClick={claimDesign} disabled={actionState === "claiming"}><UserRound aria-hidden="true" />{actionState === "claiming" ? "Claiming…" : `Claim to ${session.email}`}</Button>
            ) : session.configured ? (
              <Button asChild variant="outline"><Link href={`/auth/sign-in?next=/design/${project.id}`}><UserRound aria-hidden="true" />Sign in to claim</Link></Button>
            ) : (
              <span className="account-setup-note">Supabase configuration enables account claiming.</span>
            )}
            {actionState === "confirm-archive" ? (
              <span className="archive-confirm"><span>Archive this design?</span><button type="button" onClick={archiveDesign}>Confirm</button><button type="button" onClick={() => setActionState("idle")}>Cancel</button></span>
            ) : (
              <button className="archive-button" type="button" onClick={() => setActionState("confirm-archive")}><Archive aria-hidden="true" />Archive</button>
            )}
          </div>
          {actionState === "error" && <p className="field-error" role="alert">That action could not be completed. Your saved design was not changed.</p>}
        </section>
      </div>
    </div>
  );
}
