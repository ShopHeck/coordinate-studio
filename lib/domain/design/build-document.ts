import type { CatalogEngravingArea } from "@/lib/domain/catalog/types";
import { layoutDesignDocument, type DesignTemplateSlug } from "@/lib/domain/design/layout";
import type { Personalization } from "@/lib/domain/design/studio";
import { designFont } from "@/lib/domain/typography/fonts";

/** Server-side layout using the bundled outline fonts. */
export function buildDesignDocument(input: {
  templateSlug: DesignTemplateSlug;
  personalization: Personalization;
  engravingArea: CatalogEngravingArea;
  formattedCoordinates: string;
  placeLabel?: string | null;
}) {
  return layoutDesignDocument({ ...input, font: designFont(input.personalization.fontFamily) });
}
