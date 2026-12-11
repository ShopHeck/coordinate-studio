"use client";

import { useEffect, useState } from "react";

import type { DesignFontFamily, GlyphFontData } from "@/lib/domain/typography/glyph-font";

const loaders: Record<DesignFontFamily, () => Promise<{ default: unknown }>> = {
  serif: () => import("@/lib/domain/typography/fonts/serif.json"),
  sans: () => import("@/lib/domain/typography/fonts/sans.json"),
  condensed: () => import("@/lib/domain/typography/fonts/condensed.json"),
};
const cache = new Map<DesignFontFamily, GlyphFontData>();

/** Lazily loads one outline font so the designer bundle does not carry all three. */
export function useGlyphFont(family: DesignFontFamily) {
  const [loaded, setLoaded] = useState<{ family: DesignFontFamily; font: GlyphFontData } | null>(null);
  const cached = cache.get(family);

  useEffect(() => {
    if (cache.has(family)) return;
    let active = true;
    void loaders[family]().then((module) => {
      const font = module.default as GlyphFontData;
      cache.set(family, font);
      if (active) setLoaded({ family, font });
    });
    return () => {
      active = false;
    };
  }, [family]);

  return cached ?? (loaded?.family === family ? loaded.font : null);
}
