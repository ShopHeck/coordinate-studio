// Deterministic glyph-outline typography shared by the storefront preview, the hosted
// designer, layout validation, and production SVG export. Text is measured and drawn
// from the same advance widths and outlines, so the approved preview and the engraving
// file cannot diverge through font substitution on a shopper's or operator's device.
// Kerning is intentionally not applied anywhere, which keeps measurement and rendering
// identical.

export const DESIGN_FONT_SET = "cs-fonts-2026-12";

export const designFontFamilies = ["serif", "sans", "condensed"] as const;
export type DesignFontFamily = (typeof designFontFamilies)[number];

export type GlyphFontData = {
  fontSet: string;
  family: string;
  name: string;
  unitsPerEm: number;
  ascender: number;
  descender: number;
  /** Character → [advance width in font units, outline path in font units with y up]. */
  glyphs: Record<string, [number, string]>;
};

export type GlyphFontProvider = (family: DesignFontFamily) => GlyphFontData;

// Typographic equivalents used when a face has no dedicated glyph. The document keeps
// the original character; measurement and rendering both use the substitute.
const substitutions: Record<string, string> = {
  "′": "'",
  "″": "\"",
};

function glyphFor(font: GlyphFontData, char: string) {
  return font.glyphs[char] ?? (substitutions[char] ? font.glyphs[substitutions[char]] : undefined);
}

/** Unique characters, in order of first appearance, that the font cannot engrave. */
export function unsupportedCharacters(font: GlyphFontData, text: string) {
  const missing: string[] = [];
  for (const char of text) {
    if (!glyphFor(font, char) && !missing.includes(char)) missing.push(char);
  }
  return missing;
}

/** Sum of advance widths in em units (unsupported characters count as half an em). */
export function advanceEm(font: GlyphFontData, text: string) {
  let units = 0;
  for (const char of text) units += glyphFor(font, char)?.[0] ?? font.unitsPerEm / 2;
  return units / font.unitsPerEm;
}

export function characterCount(text: string) {
  return [...text].length;
}

export function measureTextMm(font: GlyphFontData, text: string, fontSizeMm: number, letterSpacingMm: number) {
  return advanceEm(font, text) * fontSizeMm + Math.max(0, characterCount(text) - 1) * letterSpacingMm;
}

/** Line box height and baseline offset as multiples of the font size. */
export function lineMetricsEm(font: GlyphFontData) {
  const ascender = font.ascender / font.unitsPerEm;
  const descender = -font.descender / font.unitsPerEm;
  return { ascender, height: ascender + descender };
}

export function formatMm(value: number) {
  const fixed = value.toFixed(3).replace(/\.?0+$/, "");
  return fixed === "-0" ? "0" : fixed;
}

const commandPattern = /([MLQCZ])([^MLQCZ]*)/g;

/**
 * Converts text to one absolute SVG path in millimetres. The left edge of the first glyph
 * is at `xMm` and the baseline at `baselineMm`; only M/L/Q/C/Z commands with numeric
 * arguments are emitted, so the result is safe to place in an allowlist-built SVG.
 */
export function textOutlinePath(input: {
  font: GlyphFontData;
  text: string;
  xMm: number;
  baselineMm: number;
  fontSizeMm: number;
  letterSpacingMm: number;
}) {
  const { font, fontSizeMm, letterSpacingMm, baselineMm } = input;
  const scale = fontSizeMm / font.unitsPerEm;
  let penX = input.xMm;
  const parts: string[] = [];
  for (const char of input.text) {
    const glyph = glyphFor(font, char);
    if (glyph) {
      const originX = penX;
      for (const match of glyph[1].matchAll(commandPattern)) {
        const [, command, args] = match;
        if (command === "Z") {
          parts.push("Z");
          continue;
        }
        const numbers = args.trim().split(/\s+/).map(Number);
        const points: string[] = [];
        for (let index = 0; index + 1 < numbers.length; index += 2) {
          points.push(`${formatMm(originX + numbers[index] * scale)} ${formatMm(baselineMm - numbers[index + 1] * scale)}`);
        }
        parts.push(`${command}${points.join(" ")}`);
      }
    }
    penX += (glyph?.[0] ?? font.unitsPerEm / 2) * scale + letterSpacingMm;
  }
  return parts.join("");
}
