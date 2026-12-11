// Additional engraving areas on the storefront (the back of a pendant, the inside of
// a ring). Loaded only for products whose merchant configured extra areas. Each area
// is text only, with its own template; the server lays every area out again on
// approval and decides which are required, so nothing here is authoritative.

import type { CatalogEngravingArea } from "@/lib/domain/catalog/types";
import type { DesignDocument, TemplateDefinition, TemplateTextField } from "@/lib/domain/design/layout";
import type { DesignFontFamily, GlyphFontData } from "@/lib/domain/typography/glyph-font";

export type StorefrontArea = {
  engravingArea: CatalogEngravingArea;
  required: boolean;
  template: { id: string; name: string; definition: TemplateDefinition };
};

export type AreaValue = {
  areaId: string;
  primaryText: string;
  dateText: string;
  message: string;
  fontFamily: DesignFontFamily;
};

type Engine = {
  layout: (input: {
    template: TemplateDefinition;
    personalization: Record<string, unknown>;
    engravingArea: CatalogEngravingArea;
    formattedCoordinates: string;
    placeLabel: string | null;
    font: GlyphFontData;
  }) => DesignDocument;
  svg: (document: DesignDocument, fonts: () => GlyphFontData) => string;
};

export type EngineLoader = (family: DesignFontFamily) => Promise<[Engine, GlyphFontData]>;

const FIELDS: TemplateTextField[] = ["primaryText", "dateText", "message"];
const FONT_LABELS: Record<DesignFontFamily, string> = { serif: "Keepsake serif", sans: "Modern sans", condensed: "Workshop condensed" };

type AreaState = {
  area: StorefrontArea;
  inputs: Partial<Record<TemplateTextField, HTMLInputElement>>;
  font: HTMLSelectElement | null;
  art: HTMLElement;
  stage: HTMLElement;
  message: HTMLElement;
  ok: boolean;
  seq: number;
};

// Inline styles: the eager theme stylesheet is at its size budget, and these elements
// exist only on products with extra areas. Labels and messages reuse the block's classes.
const FIELDSET_STYLE = "display:grid;gap:12px;margin:14px 0 0;padding:12px;border:1px solid #d9d6cc;border-radius:10px";
const STAGE_STYLE = "position:relative;width:100%;border:1px dashed #b9b3a3;border-radius:6px;background:#efebe2;color:#2a2722";
/** Preview height cap in CSS pixels; the width follows the area's aspect ratio. */
const STAGE_MAX_HEIGHT = 140;
const ART_STYLE = "position:absolute;inset:0;background:currentColor;"
  + "-webkit-mask:var(--cs-art) center/100% 100% no-repeat;mask:var(--cs-art) center/100% 100% no-repeat";

function make<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, text?: string) {
  const element = doc.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

/** The shopper's entries for one area, limited to the fields its template collects. */
export function areaValue(area: StorefrontArea, read: (field: TemplateTextField) => string, font?: string): AreaValue {
  const fields = area.template.definition.fields;
  const fonts = area.template.definition.fonts;
  const value = (field: TemplateTextField) => (fields[field] ? read(field).trim() : "");
  return {
    areaId: area.engravingArea.id,
    primaryText: value("primaryText"),
    dateText: value("dateText"),
    message: value("message"),
    fontFamily: fonts.includes(font as DesignFontFamily) ? font as DesignFontFamily : area.template.definition.defaultFont,
  };
}

export function isEmptyValue(value: AreaValue) {
  return !value.primaryText && !value.dateText && !value.message;
}

/** Builds one fieldset per area. The controller's own input listener re-renders on edits. */
export function mountAreas(container: HTMLElement, areas: StorefrontArea[]) {
  const doc = container.ownerDocument;
  const states: AreaState[] = areas.map((area, index) => {
    const definition = area.template.definition;
    const set = make(doc, "fieldset");
    set.className = "cs-personalizer__fields cs-personalizer__area";
    set.style.cssText = FIELDSET_STYLE;
    set.append(make(doc, "legend", area.required ? area.engravingArea.name : `${area.engravingArea.name} (optional)`));
    const inputs: AreaState["inputs"] = {};
    for (const field of FIELDS) {
      const rule = definition.fields[field];
      if (!rule) continue;
      const input = make(doc, "input");
      input.name = `cs-area-${index}-${field}`;
      input.maxLength = rule.maxLength;
      input.autocomplete = "off";
      if (rule.uppercase) input.style.textTransform = "uppercase";
      const label = make(doc, "label", rule.required ? rule.label : `${rule.label} (optional)`);
      label.append(input);
      inputs[field] = input;
      set.append(label);
    }
    let font: HTMLSelectElement | null = null;
    if (definition.fonts.length > 1) {
      font = make(doc, "select");
      font.name = `cs-area-${index}-font`;
      for (const family of definition.fonts) {
        const option = make(doc, "option", FONT_LABELS[family]);
        option.value = family;
        font.append(option);
      }
      font.value = definition.defaultFont;
      const label = make(doc, "label", "Typeface");
      label.append(font);
      set.append(label);
    }
    const stage = make(doc, "div");
    stage.className = "cs-personalizer__area-preview";
    stage.setAttribute("aria-hidden", "true");
    stage.style.cssText = STAGE_STYLE;
    stage.style.aspectRatio = `${area.engravingArea.widthMm}/${area.engravingArea.heightMm}`;
    stage.style.maxWidth = `${Math.round(STAGE_MAX_HEIGHT * area.engravingArea.widthMm / area.engravingArea.heightMm)}px`;
    const art = make(doc, "i");
    art.style.cssText = ART_STYLE;
    stage.append(art);
    const message = make(doc, "p");
    message.className = "cs-personalizer__validation";
    message.setAttribute("aria-live", "polite");
    message.hidden = true;
    set.append(stage, message);
    container.append(set);
    return { area, inputs, font, art, stage, message, ok: !area.required, seq: 0 };
  });
  const valueOf = (state: AreaState) => areaValue(state.area, (field) => state.inputs[field]?.value ?? "", state.font?.value);

  return {
    /** Entries for the approval request; areas left empty are omitted. */
    values(): AreaValue[] {
      return states.map(valueOf).filter((value) => !isEmptyValue(value));
    },
    /** True when every required area is filled and every filled area fits. */
    ok() {
      return states.every((state) => state.ok);
    },
    /** Lays out each area with the shared engine; resolves once all previews are current. */
    async render(load: EngineLoader) {
      await Promise.all(states.map(async (state) => {
        const value = valueOf(state);
        const seq = ++state.seq;
        if (isEmptyValue(value)) {
          state.ok = !state.area.required;
          state.art.style.removeProperty("--cs-art");
          state.stage.style.borderColor = "";
          state.message.textContent = state.area.required ? `Add text for the ${state.area.engravingArea.name.toLowerCase()}.` : "";
          state.message.hidden = !state.area.required;
          return;
        }
        const [engine, font] = await load(value.fontFamily);
        if (seq !== state.seq) return;
        const document = engine.layout({
          template: state.area.template.definition,
          personalization: {
            templateId: state.area.template.id,
            primaryText: value.primaryText,
            secondaryText: "",
            dateText: value.dateText,
            message: value.message,
            fontFamily: value.fontFamily,
            alignment: "center",
            fontScale: 1,
            letterSpacingMm: 0.04,
          },
          engravingArea: state.area.engravingArea,
          formattedCoordinates: "",
          placeLabel: null,
          font,
        });
        state.ok = document.fitsSafeArea;
        state.art.style.setProperty("--cs-art", `url("data:image/svg+xml,${encodeURIComponent(engine.svg(document, () => font))}")`);
        state.stage.style.borderColor = document.fitsSafeArea ? "" : "#e0664e";
        state.message.textContent = document.warnings.map((warning) => warning.message).join(" ");
        state.message.hidden = !document.warnings.length;
      }));
    },
  };
}

export type AreasController = ReturnType<typeof mountAreas>;
