"use client";

import { useMemo } from "react";

import type { DesignDocument } from "@/lib/domain/design/layout";
import { renderDesignSvg } from "@/lib/domain/design/render-svg";
import type { GlyphFontData } from "@/lib/domain/typography/glyph-font";

type DesignCanvasProps = { document: DesignDocument; font: GlyphFontData };

// Renders the same allowlist-built outline SVG that production exports, as an image,
// so the preview cannot drift from the engraving file.
export default function DesignCanvas({ document, font }: DesignCanvasProps) {
  const source = useMemo(() => {
    const svg = renderDesignSvg(document, () => font, { color: "#decba5", showSafeArea: true });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [document, font]);
  const summary = document.elements.map((element) => `${element.role}: ${element.content}`).join(". ");

  return (
    <div className="design-canvas">
      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URI, not a remote asset */}
      <img
        src={source}
        alt={`Engraving preview. ${summary}. ${document.fitsSafeArea ? "All elements fit the safe area." : "The design has safe-area warnings."}`}
        style={{ display: "block", width: "100%", height: "auto", aspectRatio: `${document.engravingArea.widthMm} / ${document.engravingArea.heightMm}` }}
      />
    </div>
  );
}
