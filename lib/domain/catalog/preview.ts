import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";
import { templateSlugs } from "@/lib/domain/design/layout";

import type { PublicCatalog } from "./types";

export const previewCatalog: PublicCatalog = {
  tenant: {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "coordinate-studio-demo",
    name: "Coordinate Studio Demo",
  },
  source: "preview",
  persistent: false,
  templates: [
    ["00000000-0000-4000-8000-000000000501", "minimal-coordinates", "Minimal Coordinates", "Coordinates centered with maximum breathing room."],
    ["00000000-0000-4000-8000-000000000502", "coordinates-with-date", "Coordinates with Date", "A date paired with the selected coordinates."],
    ["00000000-0000-4000-8000-000000000503", "coordinates-with-names", "Coordinates with Names", "Names or initials above the coordinates."],
    ["00000000-0000-4000-8000-000000000504", "compass-location", "Compass Location", "A restrained compass mark beside the coordinates."],
    ["00000000-0000-4000-8000-000000000505", "heart-location", "Heart Location", "A heart marker paired with the meaningful place."],
    ["00000000-0000-4000-8000-000000000506", "location-and-short-message", "Location and Short Message", "A place name with a short personal message."],
  ].map(([id, slug, name, description]) => ({
    id,
    slug,
    name,
    description,
    version: 1,
    definition: builtinTemplateDefinition(templateSlugs.find((key) => key === slug) ?? "minimal-coordinates"),
    productIds: ["00000000-0000-4000-8000-000000000101"],
  })),
  products: [
    {
      id: "00000000-0000-4000-8000-000000000101",
      slug: "bar-pendant",
      sku: "BAR-PENDANT",
      name: "Bar Pendant",
      description: "A slim stainless-steel pendant for location-inspired engravings.",
      basePriceCents: 6400,
      currency: "USD",
      estimatedProductionSec: 420,
      variants: [
        {
          id: "00000000-0000-4000-8000-000000000201",
          sku: "BAR-PENDANT-BLK",
          name: "Matte Black",
          color: "Matte Black",
          size: null,
          priceCents: 6400,
          material: {
            id: "00000000-0000-4000-8000-000000000301",
            name: "Matte black stainless steel",
            code: "SS-MATTE-BLACK",
          },
          engravingArea: {
            id: "00000000-0000-4000-8000-000000000401",
            name: "Front",
            widthMm: 38,
            heightMm: 8,
            marginTopMm: 0.7,
            marginRightMm: 0.9,
            marginBottomMm: 0.7,
            marginLeftMm: 0.9,
          },
          preview: null,
        },
      ],
    },
  ],
};
