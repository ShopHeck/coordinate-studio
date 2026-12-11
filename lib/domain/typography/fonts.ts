// Static registry of the bundled outline fonts for server code and tests. Client code
// loads fonts lazily (see components/designer/use-glyph-font.ts and the storefront
// engine) to keep them out of eager bundles.

import condensed from "@/lib/domain/typography/fonts/condensed.json";
import sans from "@/lib/domain/typography/fonts/sans.json";
import serif from "@/lib/domain/typography/fonts/serif.json";
import {
  DESIGN_FONT_SET,
  type DesignFontFamily,
  type GlyphFontData,
} from "@/lib/domain/typography/glyph-font";

const fonts: Record<DesignFontFamily, GlyphFontData> = {
  serif: serif as unknown as GlyphFontData,
  sans: sans as unknown as GlyphFontData,
  condensed: condensed as unknown as GlyphFontData,
};

export function designFont(family: DesignFontFamily, fontSet = DESIGN_FONT_SET): GlyphFontData {
  if (fontSet !== DESIGN_FONT_SET) throw new Error("UNSUPPORTED_DESIGN_FONT_SET");
  return fonts[family];
}
