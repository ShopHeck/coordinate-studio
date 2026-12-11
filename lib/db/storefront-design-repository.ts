import "server-only";

import {
  DesignStatus,
  type Prisma,
  type PrismaClient,
  StorefrontDesignSessionStatus,
} from "@prisma/client";
import { z } from "zod";

import { getServerEnv, requireEnv } from "@/lib/config/env";
import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { catalogRenderTransformSchema } from "@/lib/domain/catalog/render-profile";
import { normalizeLocationProject } from "@/lib/domain/design/project";
import { buildDesignDocument } from "@/lib/domain/design/build-document";
import {
  personalizationSchema,
  type DesignDocument,
  type StudioCanvasState,
} from "@/lib/domain/design/studio";
import { resolveTemplateDefinition } from "@/lib/domain/design/template-definition";
import {
  shopifyNumericIdFromGid,
  shopifyProductGid,
  shopifyVariantGid,
  type StorefrontDesignInput,
} from "@/lib/domain/storefront/design-session";
import { SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG } from "@/lib/domain/storefront/availability";
import {
  approvedPersonalizationFeeSchema,
  DESIGN_LINE_PROPERTY,
  FEE_LINE_PROPERTY,
  FEE_REQUIRED_VALUE,
} from "@/lib/domain/storefront/personalization-fee";
import { readPersonalizationFee } from "@/lib/db/storefront-fee-repository";
import { createGuestToken, hashGuestToken } from "@/lib/security/guest-token";

type DatabaseClient = PrismaClient | Prisma.TransactionClient;

export class StorefrontDesignRepositoryError extends Error {
  constructor(public readonly code:
    | "STOREFRONT_PRODUCT_UNAVAILABLE"
    | "STOREFRONT_VARIANT_UNAVAILABLE"
    | "STOREFRONT_RENDER_UNAVAILABLE"
    | "STOREFRONT_PERSONALIZATION_PAUSED"
    | "STOREFRONT_SESSION_NOT_FOUND"
    | "STOREFRONT_SESSION_EXPIRED"
    | "STOREFRONT_TEMPLATE_UNAVAILABLE"
    | "STOREFRONT_DESIGN_UNSAFE"
    | "STOREFRONT_SESSION_CONFLICT") {
    super(code);
  }
}

function sessionExpiry(now = new Date()) {
  return new Date(now.getTime() + getServerEnv().STOREFRONT_DESIGN_SESSION_MINUTES * 60_000);
}

function engravingAreaDto(area: {
  id: string;
  name: string;
  widthMm: { toNumber(): number };
  heightMm: { toNumber(): number };
  marginTopMm: { toNumber(): number };
  marginRightMm: { toNumber(): number };
  marginBottomMm: { toNumber(): number };
  marginLeftMm: { toNumber(): number };
}) {
  return {
    id: area.id,
    name: area.name,
    widthMm: area.widthMm.toNumber(),
    heightMm: area.heightMm.toNumber(),
    marginTopMm: area.marginTopMm.toNumber(),
    marginRightMm: area.marginRightMm.toNumber(),
    marginBottomMm: area.marginBottomMm.toNumber(),
    marginLeftMm: area.marginLeftMm.toNumber(),
  };
}

async function loadReadyVariant(
  prisma: DatabaseClient,
  input: { shopDomain: string; externalProductId: string; externalVariantId: string },
) {
  const productLink = await prisma.storefrontProductLink.findFirst({
    where: {
      externalProductId: input.externalProductId,
      status: "ACTIVE",
      connection: {
        shopDomain: input.shopDomain,
        provider: "SHOPIFY",
        status: "ACTIVE",
        disconnectedAt: null,
      },
      product: { status: "ACTIVE", deletedAt: null },
    },
    select: { connectionId: true, tenantId: true, productId: true },
  });
  if (!productLink) throw new StorefrontDesignRepositoryError("STOREFRONT_PRODUCT_UNAVAILABLE");

  const availability = await prisma.featureFlag.findUnique({
    where: {
      tenantId_key: {
        tenantId: productLink.tenantId,
        key: SHOPIFY_STOREFRONT_PERSONALIZATION_FLAG,
      },
    },
    select: { enabled: true },
  });
  if (availability?.enabled === false) {
    throw new StorefrontDesignRepositoryError("STOREFRONT_PERSONALIZATION_PAUSED");
  }

  const variantLink = await prisma.storefrontVariantLink.findFirst({
    where: {
      connectionId: productLink.connectionId,
      tenantId: productLink.tenantId,
      externalVariantId: input.externalVariantId,
      status: "ACTIVE",
      productVariant: { productId: productLink.productId, isActive: true },
    },
    select: { productVariantId: true },
  });
  if (!variantLink) throw new StorefrontDesignRepositoryError("STOREFRONT_VARIANT_UNAVAILABLE");

  const variant = await prisma.productVariant.findFirst({
    where: {
      id: variantLink.productVariantId,
      productId: productLink.productId,
      isActive: true,
      product: { tenantId: productLink.tenantId, status: "ACTIVE", deletedAt: null },
    },
    include: {
      engravingAreas: { orderBy: { createdAt: "asc" }, take: 1 },
      material: true,
      renderProfiles: {
        where: {
          tenantId: productLink.tenantId,
          status: "APPROVED",
          storefrontMediaAsset: { status: "READY" },
        },
        orderBy: { version: "desc" },
        take: 1,
        include: { storefrontMediaAsset: true },
      },
      product: {
        include: {
          engravingAreas: { where: { productVariantId: null }, orderBy: { createdAt: "asc" }, take: 1 },
          templateProducts: {
            orderBy: { sortOrder: "asc" },
            include: { template: true },
          },
        },
      },
    },
  });
  if (!variant || !variant.materialId || !variant.material?.isActive) {
    throw new StorefrontDesignRepositoryError("STOREFRONT_VARIANT_UNAVAILABLE");
  }
  const area = variant.engravingAreas[0] ?? variant.product.engravingAreas[0];
  const profile = variant.renderProfiles[0];
  const transform = profile ? catalogRenderTransformSchema.safeParse(profile.transform) : null;
  const asset = profile?.storefrontMediaAsset;
  const templates = variant.product.templateProducts
    .map(({ template }) => ({ template, definition: resolveTemplateDefinition(template.canvasDefinition) }))
    .filter(({ template, definition }) => (
      template.tenantId === productLink.tenantId
      && template.status === "ACTIVE"
      && !template.deletedAt
      && definition !== null
    ));
  if (
    !area
    || !profile
    || !transform?.success
    || !asset
    || !asset.publicUrl
    || !asset.checksum
    || !asset.widthPx
    || !asset.heightPx
    || templates.length === 0
  ) {
    throw new StorefrontDesignRepositoryError("STOREFRONT_RENDER_UNAVAILABLE");
  }
  return {
    tenantId: productLink.tenantId,
    connectionId: productLink.connectionId,
    productId: productLink.productId,
    productVariantId: variant.id,
    externalProductId: input.externalProductId,
    externalVariantId: input.externalVariantId,
    product: { name: variant.product.name },
    variant: { name: variant.name, sku: variant.sku },
    engravingArea: engravingAreaDto(area),
    templates: templates.map(({ template, definition }) => ({
      id: template.id,
      slug: template.slug,
      name: template.name,
      description: template.description,
      version: template.version,
      definition: definition!,
    })),
    preview: {
      imageUrl: asset.publicUrl,
      altText: asset.altText ?? variant.product.name,
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      mediaAssetId: asset.id,
      mediaAssetVersion: asset.version,
      mediaChecksum: asset.checksum,
      renderProfileId: profile.id,
      renderProfileVersion: profile.version,
      transform: transform.data,
    },
  };
}

function publicSessionView(
  session: { id: string; expiresAt: Date },
  accessToken: string,
  ready: Awaited<ReturnType<typeof loadReadyVariant>>,
) {
  return {
    session: {
      id: session.id,
      accessToken,
      expiresAt: session.expiresAt.toISOString(),
    },
    product: {
      name: ready.product.name,
      variant: {
        id: shopifyNumericIdFromGid(ready.externalVariantId, "ProductVariant"),
        name: ready.variant.name,
        sku: ready.variant.sku,
      },
      engravingArea: ready.engravingArea,
      templates: ready.templates.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        definition: template.definition,
      })),
      preview: {
        imageUrl: ready.preview.imageUrl,
        altText: ready.preview.altText,
        widthPx: ready.preview.widthPx,
        heightPx: ready.preview.heightPx,
        transform: ready.preview.transform,
      },
    },
  };
}

export async function startStorefrontDesignSession(input: {
  shopDomain: string;
  productId: string;
  variantId: string;
}) {
  const accessToken = createGuestToken();
  const accessTokenHash = await hashGuestToken(accessToken, requireEnv("SESSION_HASH_SECRET"));
  return withPrisma(async (prisma) => {
    const ready = await loadReadyVariant(prisma, {
      shopDomain: input.shopDomain,
      externalProductId: shopifyProductGid(input.productId),
      externalVariantId: shopifyVariantGid(input.variantId),
    });
    const session = await prisma.storefrontDesignSession.create({
      data: {
        tenantId: ready.tenantId,
        connectionId: ready.connectionId,
        productId: ready.productId,
        productVariantId: ready.productVariantId,
        externalProductId: ready.externalProductId,
        externalVariantId: ready.externalVariantId,
        accessTokenHash,
        expiresAt: sessionExpiry(),
      },
      select: { id: true, expiresAt: true },
    });
    return publicSessionView(session, accessToken, ready);
  });
}

async function authenticateSession(input: {
  prisma: DatabaseClient;
  shopDomain: string;
  sessionId: string;
  sessionTokenHash: string;
  allowApproved?: boolean;
}) {
  const session = await input.prisma.storefrontDesignSession.findFirst({
    where: {
      id: input.sessionId,
      accessTokenHash: input.sessionTokenHash,
      connection: {
        shopDomain: input.shopDomain,
        provider: "SHOPIFY",
        status: "ACTIVE",
        disconnectedAt: null,
      },
      status: input.allowApproved
        ? { in: [StorefrontDesignSessionStatus.STARTED, StorefrontDesignSessionStatus.APPROVED] }
        : StorefrontDesignSessionStatus.STARTED,
    },
  });
  if (!session) throw new StorefrontDesignRepositoryError("STOREFRONT_SESSION_NOT_FOUND");
  if (session.expiresAt <= new Date() && session.status === StorefrontDesignSessionStatus.STARTED) {
    throw new StorefrontDesignRepositoryError("STOREFRONT_SESSION_EXPIRED");
  }
  return session;
}

async function sessionHash(sessionToken: string) {
  return hashGuestToken(sessionToken, requireEnv("SESSION_HASH_SECRET"));
}

async function loadSessionDesignContext(input: {
  prisma: DatabaseClient;
  shopDomain: string;
  sessionId: string;
  sessionTokenHash: string;
  allowApproved?: boolean;
}) {
  const session = await authenticateSession(input);
  const ready = await loadReadyVariant(input.prisma, {
    shopDomain: input.shopDomain,
    externalProductId: session.externalProductId,
    externalVariantId: session.externalVariantId,
  });
  if (
    ready.tenantId !== session.tenantId
    || ready.connectionId !== session.connectionId
    || ready.productId !== session.productId
    || ready.productVariantId !== session.productVariantId
  ) {
    throw new StorefrontDesignRepositoryError("STOREFRONT_SESSION_NOT_FOUND");
  }
  return { session, ready };
}

function buildSessionDocument(
  ready: Awaited<ReturnType<typeof loadReadyVariant>>,
  input: StorefrontDesignInput,
) {
  const personalization = personalizationSchema.parse(input.personalization);
  const template = ready.templates.find((item) => item.id === personalization.templateId);
  if (!template) throw new StorefrontDesignRepositoryError("STOREFRONT_TEMPLATE_UNAVAILABLE");
  const normalizedLocation = normalizeLocationProject({
    productVariantId: ready.productVariantId,
    name: input.location.placeLabel ?? "Shopify storefront design",
    ...input.location,
  });
  const document = buildDesignDocument({
    template: template.definition,
    personalization,
    engravingArea: ready.engravingArea,
    formattedCoordinates: normalizedLocation.formattedCoordinates,
    placeLabel: normalizedLocation.placeLabel,
  });
  return { personalization, template, normalizedLocation, document };
}

export async function previewStorefrontDesign(input: {
  shopDomain: string;
  design: StorefrontDesignInput;
}) {
  const tokenHash = await sessionHash(input.design.sessionToken);
  return withPrismaRead(async (prisma) => {
    const { ready } = await loadSessionDesignContext({
      prisma,
      shopDomain: input.shopDomain,
      sessionId: input.design.sessionId,
      sessionTokenHash: tokenHash,
    });
    const { document, normalizedLocation } = buildSessionDocument(ready, input.design);
    return {
      formattedCoordinates: normalizedLocation.formattedCoordinates,
      document,
      preview: {
        imageUrl: ready.preview.imageUrl,
        altText: ready.preview.altText,
        widthPx: ready.preview.widthPx,
        heightPx: ready.preview.heightPx,
        transform: ready.preview.transform,
      },
    };
  });
}

export async function authorizeStorefrontPlaceSearch(input: {
  shopDomain: string;
  sessionId: string;
  sessionToken: string;
}) {
  const tokenHash = await sessionHash(input.sessionToken);
  await withPrismaRead((prisma) => loadSessionDesignContext({
    prisma,
    shopDomain: input.shopDomain,
    sessionId: input.sessionId,
    sessionTokenHash: tokenHash,
  }));
}

function elementCreateData(document: DesignDocument) {
  return document.elements.map((element, index) => ({
    type: element.type === "coordinates" ? "COORDINATES" as const : element.type.toUpperCase() as "TEXT" | "ICON" | "DIVIDER",
    name: element.role,
    content: element.content,
    xMm: element.xMm,
    yMm: element.yMm,
    widthMm: element.widthMm,
    heightMm: element.heightMm,
    zIndex: index,
    isLocked: true,
    style: {
      fontSizeMm: element.fontSizeMm,
      fontFamily: element.fontFamily,
      alignment: element.alignment,
      letterSpacingMm: element.letterSpacingMm,
    },
  }));
}

const SHOPPER_TEXT_ELEMENTS = new Set(["names", "date", "message"]);

/** The shopper-entered text exactly as engraved, taken from the approved document. */
function cartEngravingDetail(document?: { elements?: Array<{ id?: unknown; content?: unknown }> } | null) {
  const parts = (document?.elements ?? [])
    .filter((element) => typeof element.id === "string" && SHOPPER_TEXT_ELEMENTS.has(element.id))
    .map((element) => (typeof element.content === "string" ? element.content.trim() : ""))
    .filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

function approvedFeeVariantId(snapshot: unknown) {
  const fee = z.object({
    storefrontBinding: z.object({ personalizationFee: approvedPersonalizationFeeSchema.optional() }).passthrough(),
  }).passthrough().safeParse(snapshot);
  return fee.success ? fee.data.storefrontBinding.personalizationFee?.externalVariantId ?? null : null;
}

function approvedResult(session: {
  designReference: string | null;
  designProjectId: string | null;
  externalVariantId: string;
}, details?: {
  formattedCoordinates?: string | null;
  placeLabel?: string | null;
  templateName?: string | null;
  engravingText?: string | null;
}, feeVariantId?: string | null) {
  if (!session.designReference || !session.designProjectId) {
    throw new StorefrontDesignRepositoryError("STOREFRONT_SESSION_CONFLICT");
  }
  const properties: Record<string, string> = {
    [DESIGN_LINE_PROPERTY]: session.designReference,
  };
  if (feeVariantId) properties[FEE_LINE_PROPERTY] = FEE_REQUIRED_VALUE;
  if (details?.formattedCoordinates) properties.Coordinates = details.formattedCoordinates;
  if (details?.placeLabel) properties.Place = details.placeLabel;
  if (details?.templateName) properties.Layout = details.templateName;
  if (details?.engravingText) properties.Engraving = details.engravingText;
  if (!Object.keys(properties).some((key) => !key.startsWith("_"))) {
    properties.Personalization = "Coordinate design approved";
  }
  return {
    designReference: session.designReference,
    cart: {
      variantId: shopifyNumericIdFromGid(session.externalVariantId, "ProductVariant"),
      properties,
      feeVariantId: feeVariantId ? shopifyNumericIdFromGid(feeVariantId, "ProductVariant") : null,
    },
  };
}

export async function approveStorefrontDesign(input: {
  shopDomain: string;
  design: StorefrontDesignInput;
}) {
  const tokenHash = await sessionHash(input.design.sessionToken);
  const guestTokenHash = await sessionHash(createGuestToken());
  const designReference = `csd_${createGuestToken()}`;
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const { session, ready } = await loadSessionDesignContext({
      prisma: transaction,
      shopDomain: input.shopDomain,
      sessionId: input.design.sessionId,
      sessionTokenHash: tokenHash,
      allowApproved: true,
    });
    if (session.status === StorefrontDesignSessionStatus.APPROVED) {
      const existingProject = session.designProjectId
        ? await transaction.designProject.findUnique({
          where: { id: session.designProjectId },
          select: {
            formattedCoordinates: true,
            placeLabel: true,
            template: { select: { name: true } },
            canvasState: true,
            approvedSnapshot: true,
          },
        })
        : null;
      const existingCanvas = existingProject?.canvasState as {
        document?: { elements?: Array<{ id?: unknown; content?: unknown }> };
      } | null;
      return approvedResult(session, {
        formattedCoordinates: existingProject?.formattedCoordinates,
        placeLabel: existingProject?.placeLabel,
        templateName: existingProject?.template?.name,
        engravingText: cartEngravingDetail(existingCanvas?.document),
      }, approvedFeeVariantId(existingProject?.approvedSnapshot));
    }

    const { personalization, template, normalizedLocation, document } = buildSessionDocument(ready, input.design);
    if (!document.fitsSafeArea) throw new StorefrontDesignRepositoryError("STOREFRONT_DESIGN_UNSAFE");
    const approvedAt = new Date();
    const projectId = crypto.randomUUID();
    const fee = await readPersonalizationFee(transaction, ready.tenantId, ready.connectionId);
    const productPreview = {
      mediaAssetId: ready.preview.mediaAssetId,
      checksum: ready.preview.mediaChecksum,
      imageUrl: ready.preview.imageUrl,
      renderProfileId: ready.preview.renderProfileId,
      renderProfileVersion: ready.preview.renderProfileVersion,
      transform: ready.preview.transform,
    };
    const approvedSnapshot = {
      schemaVersion: 2,
      projectId,
      projectVersion: 1,
      approvedAt: approvedAt.toISOString(),
      tenantId: ready.tenantId,
      productVariantId: ready.productVariantId,
      storefrontBinding: {
        provider: "SHOPIFY",
        shopDomain: input.shopDomain,
        connectionId: ready.connectionId,
        externalProductId: ready.externalProductId,
        externalVariantId: ready.externalVariantId,
        ...(fee ? { personalizationFee: { externalVariantId: fee.externalVariantId } } : {}),
      },
      productPreview,
      template: { id: template.id, slug: template.slug, version: template.version, definition: template.definition },
      location: {
        latitude: normalizedLocation.latitude,
        longitude: normalizedLocation.longitude,
        coordinateFormat: input.design.location.coordinateFormat,
        formattedCoordinates: normalizedLocation.formattedCoordinates,
        placeProvider: normalizedLocation.placeProvider,
        placeProviderId: normalizedLocation.placeProviderId,
        placeLabel: normalizedLocation.placeLabel,
        placeAddress: normalizedLocation.placeAddress,
      },
      engravingArea: ready.engravingArea,
      personalization,
      document,
    };
    const canvasState: StudioCanvasState = { schemaVersion: 2, personalization, document };
    const guestSession = await transaction.guestSession.create({
      data: {
        tenantId: ready.tenantId,
        tokenHash: guestTokenHash,
        expiresAt: session.expiresAt,
      },
    });
    const project = await transaction.designProject.create({
      data: {
        id: projectId,
        tenantId: ready.tenantId,
        guestSessionId: guestSession.id,
        productVariantId: ready.productVariantId,
        templateId: template.id,
        name: normalizedLocation.name,
        status: DesignStatus.APPROVED,
        coordinateFormat: normalizedLocation.coordinateFormat,
        latitude: normalizedLocation.latitude,
        longitude: normalizedLocation.longitude,
        formattedCoordinates: normalizedLocation.formattedCoordinates,
        placeProvider: normalizedLocation.placeProvider,
        placeProviderId: normalizedLocation.placeProviderId,
        placeLabel: normalizedLocation.placeLabel,
        placeAddress: normalizedLocation.placeAddress,
        canvasState: canvasState as unknown as Prisma.InputJsonValue,
        version: 1,
        approvedAt,
        approvedVersion: 1,
        approvedSnapshot: approvedSnapshot as Prisma.InputJsonValue,
        elements: { create: elementCreateData(document) },
      },
    });
    const update = await transaction.storefrontDesignSession.updateMany({
      where: {
        id: session.id,
        status: StorefrontDesignSessionStatus.STARTED,
        designProjectId: null,
        designReference: null,
      },
      data: {
        status: StorefrontDesignSessionStatus.APPROVED,
        designProjectId: project.id,
        designReference,
        approvedAt,
      },
    });
    if (update.count !== 1) throw new StorefrontDesignRepositoryError("STOREFRONT_SESSION_CONFLICT");
    await transaction.auditLog.create({
      data: {
        tenantId: ready.tenantId,
        action: "STOREFRONT_DESIGN_APPROVED",
        entityType: "DesignProject",
        entityId: project.id,
        metadata: {
          provider: "SHOPIFY",
          connectionId: ready.connectionId,
          storefrontDesignSessionId: session.id,
        },
      },
    });
    return approvedResult({
      designReference,
      designProjectId: project.id,
      externalVariantId: ready.externalVariantId,
    }, {
      formattedCoordinates: normalizedLocation.formattedCoordinates,
      placeLabel: normalizedLocation.placeLabel,
      templateName: template.name,
      engravingText: cartEngravingDetail(document),
    }, fee?.externalVariantId);
  }));
}
