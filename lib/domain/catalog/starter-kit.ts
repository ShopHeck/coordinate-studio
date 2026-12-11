export const storefrontStarterMaterials = [
  { code: "STAINLESS-STEEL", name: "Stainless steel" },
  { code: "ANODIZED-ALUMINUM", name: "Anodized aluminum" },
  { code: "COATED-METAL", name: "Coated metal" },
  { code: "ACRYLIC", name: "Acrylic" },
  { code: "HARDWOOD", name: "Hardwood" },
  { code: "LEATHER", name: "Leather" },
] as const;

export const storefrontStarterTemplates = [
  {
    slug: "minimal-coordinates",
    name: "Minimal Coordinates",
    description: "Coordinates centered with maximum breathing room.",
  },
  {
    slug: "coordinates-with-date",
    name: "Coordinates with Date",
    description: "A date paired with the selected coordinates.",
  },
  {
    slug: "coordinates-with-names",
    name: "Coordinates with Names",
    description: "Names or initials above the coordinates.",
  },
  {
    slug: "compass-location",
    name: "Compass Location",
    description: "A restrained compass mark beside the coordinates.",
  },
  {
    slug: "heart-location",
    name: "Heart Location",
    description: "A heart marker paired with the meaningful place.",
  },
  {
    slug: "location-and-short-message",
    name: "Location and Short Message",
    description: "A place name with a short personal message.",
  },
  {
    slug: "names-and-date",
    name: "Names and Date",
    description: "Text only, for a second engraving area such as the back.",
  },
  {
    slug: "short-message",
    name: "Short Message",
    description: "Text only, for a second engraving area such as the back.",
  },
] as const;
