import { z } from "zod";

import { catalogRenderTransformSchema } from "@/lib/domain/catalog/render-profile";

const millimeters = z.number().finite().min(0).max(1_000);

const engravingAreaShape = {
  name: z.string().trim().min(1).max(80).default("Primary"),
  widthMm: z.number().finite().positive().max(1_000),
  heightMm: z.number().finite().positive().max(1_000),
  marginTopMm: millimeters,
  marginRightMm: millimeters,
  marginBottomMm: millimeters,
  marginLeftMm: millimeters,
};

type AreaGeometry = {
  widthMm: number;
  heightMm: number;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
};

function checkMargins(area: AreaGeometry, context: z.RefinementCtx) {
  if (area.marginLeftMm + area.marginRightMm >= area.widthMm) {
    context.addIssue({
      code: "custom",
      path: ["marginRightMm"],
      message: "Horizontal safe margins must leave a usable engraving width.",
    });
  }
  if (area.marginTopMm + area.marginBottomMm >= area.heightMm) {
    context.addIssue({
      code: "custom",
      path: ["marginBottomMm"],
      message: "Vertical safe margins must leave a usable engraving height.",
    });
  }
}

export const storefrontEngravingAreaSchema = z.object(engravingAreaShape).strict().superRefine(checkMargins);

export const storefrontEngravingAreaRecordSchema = storefrontEngravingAreaSchema.extend({
  id: z.string().uuid(),
}).strict();

/** Most products have one or two engraving sides; three extra areas covers ring inside/outside plus a clasp. */
export const MAX_ADDITIONAL_ENGRAVING_AREAS = 3;

/**
 * An extra engraving area on the same variant, such as the back of a pendant. It
 * engraves text only, with one text-only template the merchant picks.
 */
export const storefrontAdditionalAreaSchema = z.object({
  ...engravingAreaShape,
  name: z.string().trim().min(1).max(80).regex(/^[^<>]*$/, "Names cannot contain angle brackets."),
  templateId: z.string().uuid(),
  required: z.boolean().default(false),
}).strict().superRefine(checkMargins);

export const storefrontCalibrationSchema = z.object({
  profileId: z.string().uuid(),
  expectedUpdatedAt: z.string().datetime({ offset: true }),
  storefrontMediaAssetId: z.string().uuid(),
  materialId: z.string().uuid(),
  templateIds: z.array(z.string().uuid()).min(1).max(40)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate templates are not allowed."),
  engravingArea: storefrontEngravingAreaSchema,
  additionalAreas: z.array(storefrontAdditionalAreaSchema).max(MAX_ADDITIONAL_ENGRAVING_AREAS).default([])
    .refine(
      (areas) => new Set(areas.map((area) => area.name.toLowerCase())).size === areas.length,
      "Each engraving area needs its own name.",
    ),
  transform: catalogRenderTransformSchema,
  calibrationNotes: z.string().trim().max(500).nullable().default(null),
}).strict();

export const storefrontProfileApprovalSchema = z.object({
  profileId: z.string().uuid(),
  expectedUpdatedAt: z.string().datetime({ offset: true }),
}).strict();

export const storefrontPublicationSchema = z.object({
  action: z.enum(["publish", "unpublish"]),
}).strict();

export type StorefrontCalibrationInput = z.infer<typeof storefrontCalibrationSchema>;

export type PublicationVariantReadiness = {
  id: string;
  name: string;
  materialAssigned: boolean;
  engravingAreaValid: boolean;
  approvedRenderProfile: boolean;
};

export type PublicationReadinessInput = {
  hasActiveStorefrontLink: boolean;
  activeTemplateCount: number;
  variants: PublicationVariantReadiness[];
};

export type PublicationReadinessGate = {
  code:
    | "STOREFRONT_LINK_REQUIRED"
    | "ACTIVE_VARIANT_REQUIRED"
    | "TEMPLATE_REQUIRED"
    | "VARIANT_MATERIAL_REQUIRED"
    | "VARIANT_GEOMETRY_REQUIRED"
    | "VARIANT_RENDER_APPROVAL_REQUIRED";
  label: string;
  ready: boolean;
  variantId?: string;
};

export function evaluateProductPublicationReadiness(
  input: PublicationReadinessInput,
) {
  const gates: PublicationReadinessGate[] = [
    {
      code: "STOREFRONT_LINK_REQUIRED",
      label: "The product is linked to an active storefront selection.",
      ready: input.hasActiveStorefrontLink,
    },
    {
      code: "ACTIVE_VARIANT_REQUIRED",
      label: "At least one active variant is available.",
      ready: input.variants.length > 0,
    },
    {
      code: "TEMPLATE_REQUIRED",
      label: "At least one published engraving template is assigned.",
      ready: input.activeTemplateCount > 0,
    },
  ];

  for (const variant of input.variants) {
    gates.push(
      {
        code: "VARIANT_MATERIAL_REQUIRED",
        label: `${variant.name} has a material assignment.`,
        ready: variant.materialAssigned,
        variantId: variant.id,
      },
      {
        code: "VARIANT_GEOMETRY_REQUIRED",
        label: `${variant.name} has valid millimeter geometry and safe margins.`,
        ready: variant.engravingAreaValid,
        variantId: variant.id,
      },
      {
        code: "VARIANT_RENDER_APPROVAL_REQUIRED",
        label: `${variant.name} has an approved immutable render profile.`,
        ready: variant.approvedRenderProfile,
        variantId: variant.id,
      },
    );
  }

  return {
    ready: gates.every((gate) => gate.ready),
    gates,
  };
}
