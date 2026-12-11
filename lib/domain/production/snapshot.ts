import { z } from "zod";

import { personalizationSchema } from "@/lib/domain/design/studio";
import { templateDefinitionSchema } from "@/lib/domain/design/template-definition";
import { catalogRenderTransformSchema } from "@/lib/domain/catalog/render-profile";
import { DESIGN_FONT_SET } from "@/lib/domain/typography/glyph-font";
import { approvedPersonalizationFeeSchema } from "@/lib/domain/storefront/personalization-fee";

const millimeters = z.number().finite().min(0).max(1_000);

const engravingAreaSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  widthMm: z.number().positive().max(1_000),
  heightMm: z.number().positive().max(1_000),
  marginTopMm: millimeters,
  marginRightMm: millimeters,
  marginBottomMm: millimeters,
  marginLeftMm: millimeters,
}).strict();

const documentElementSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(["text", "coordinates", "icon", "divider"]),
  role: z.string().min(1).max(80),
  content: z.string().max(240),
  xMm: millimeters,
  yMm: millimeters,
  widthMm: millimeters,
  heightMm: millimeters,
  fontSizeMm: z.number().positive().max(100).optional(),
  fontFamily: z.enum(["serif", "sans", "condensed"]).optional(),
  alignment: z.enum(["left", "center", "right"]).optional(),
  letterSpacingMm: z.number().finite().min(-0.1).max(0.5).optional(),
  baselineMm: millimeters.optional(),
}).strict();

const designDocumentSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  fontSet: z.literal(DESIGN_FONT_SET).optional(),
  engravingArea: engravingAreaSchema,
  safeRect: z.object({
    xMm: millimeters,
    yMm: millimeters,
    widthMm: millimeters,
    heightMm: millimeters,
  }).strict(),
  elements: z.array(documentElementSchema).max(40),
  warnings: z.array(z.object({
    code: z.enum([
      "OUTSIDE_SAFE_AREA",
      "MISSING_PERSONALIZATION",
      "UNSUPPORTED_CHARACTERS",
      "TEXT_TOO_SMALL",
      "TEXT_TOO_LONG",
      "FONT_NOT_ALLOWED",
    ]),
    elementId: z.string().max(80).optional(),
    message: z.string().max(240),
  }).strict()).max(40),
  fitsSafeArea: z.literal(true),
}).strict().superRefine((document, context) => {
  if (document.schemaVersion !== 2) return;
  if (!document.fontSet) {
    context.addIssue({ code: "custom", message: "Outline documents require a font set." });
  }
  for (const element of document.elements) {
    if ((element.type === "text" || element.type === "coordinates") && element.baselineMm === undefined) {
      context.addIssue({ code: "custom", message: "Outline text elements require a baseline." });
    }
  }
});

const snapshotTemplateSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
  version: z.number().int().positive(),
  /** The definition the design was approved against; absent on older snapshots. */
  definition: templateDefinitionSchema.optional(),
}).strict();

/**
 * An additional engraving area the shopper personalized (the back of a pendant, the
 * inside of a ring). Text only: its template never engraves coordinates.
 */
const additionalAreaSnapshotSchema = z.object({
  engravingArea: engravingAreaSchema,
  template: snapshotTemplateSchema.extend({ definition: templateDefinitionSchema }).strict(),
  personalization: personalizationSchema,
  document: designDocumentSchema,
}).strict();

export const MAX_SNAPSHOT_ADDITIONAL_AREAS = 3;

export const approvedDesignSnapshotSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  projectId: z.string().uuid(),
  projectVersion: z.number().int().positive(),
  approvedAt: z.string().datetime({ offset: true }),
  tenantId: z.string().uuid(),
  productVariantId: z.string().uuid(),
  storefrontBinding: z.object({
    provider: z.literal("SHOPIFY"),
    shopDomain: z.string().regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/),
    connectionId: z.string().uuid(),
    externalProductId: z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/),
    externalVariantId: z.string().regex(/^gid:\/\/shopify\/ProductVariant\/\d+$/),
    personalizationFee: approvedPersonalizationFeeSchema.optional(),
  }).strict().optional(),
  productPreview: z.object({
    mediaAssetId: z.string().uuid(),
    checksum: z.string().regex(/^[a-f0-9]{64}$/),
    imageUrl: z.string().url(),
    renderProfileId: z.string().uuid(),
    renderProfileVersion: z.number().int().positive(),
    transform: catalogRenderTransformSchema,
  }).strict().nullable().optional(),
  template: snapshotTemplateSchema,
  location: z.object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    coordinateFormat: z.string().min(1).max(40),
    formattedCoordinates: z.string().min(1).max(160),
    placeProvider: z.string().min(1).max(40).nullable().optional(),
    placeProviderId: z.string().min(1).max(240).nullable().optional(),
    placeLabel: z.string().max(240).nullable(),
    placeAddress: z.string().max(500).nullable().optional(),
  }).strict(),
  engravingArea: engravingAreaSchema,
  personalization: personalizationSchema,
  document: designDocumentSchema,
  /** Absent on snapshots approved before additional areas, and when none were personalized. */
  additionalAreas: z.array(additionalAreaSnapshotSchema).max(MAX_SNAPSHOT_ADDITIONAL_AREAS).optional(),
}).strict().superRefine((snapshot, context) => {
  if (snapshot.schemaVersion === 2 && !snapshot.storefrontBinding) {
    context.addIssue({ code: "custom", message: "Version 2 snapshots require a storefront binding." });
  }
  if (snapshot.document.engravingArea.id !== snapshot.engravingArea.id) {
    context.addIssue({ code: "custom", message: "Engraving area identity does not match." });
  }
  const extras = snapshot.additionalAreas ?? [];
  const areaIds = new Set([snapshot.engravingArea.id]);
  for (const extra of extras) {
    if (extra.document.engravingArea.id !== extra.engravingArea.id) {
      context.addIssue({ code: "custom", message: "Additional engraving area identity does not match." });
    }
    if (extra.document.schemaVersion !== 2) {
      context.addIssue({ code: "custom", message: "Additional areas require outline documents." });
    }
    if (extra.document.elements.some((element) => element.type === "coordinates")) {
      context.addIssue({ code: "custom", message: "Additional areas engrave text only." });
    }
    if (areaIds.has(extra.engravingArea.id)) {
      context.addIssue({ code: "custom", message: "Each engraving area can appear once." });
    }
    areaIds.add(extra.engravingArea.id);
  }
  for (const area of [snapshot.engravingArea, ...extras.map((extra) => extra.engravingArea)]) {
    if (area.marginLeftMm + area.marginRightMm >= area.widthMm) {
      context.addIssue({ code: "custom", message: "Horizontal margins exceed the engraving area." });
    }
    if (area.marginTopMm + area.marginBottomMm >= area.heightMm) {
      context.addIssue({ code: "custom", message: "Vertical margins exceed the engraving area." });
    }
  }
});

export type ApprovedDesignSnapshot = z.infer<typeof approvedDesignSnapshotSchema>;
