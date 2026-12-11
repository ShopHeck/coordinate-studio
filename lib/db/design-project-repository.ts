import "server-only";

import { DesignStatus, type DesignProject, type Prisma, type PrismaClient } from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import {
  normalizeLocationProject,
  toApiCoordinateFormat,
  type LocationProjectInput,
  type UpdateLocationProjectInput,
} from "@/lib/domain/design/project";
import { buildDesignDocument } from "@/lib/domain/design/build-document";
import { resolveTemplateDefinition } from "@/lib/domain/design/template-definition";
import {
  isStudioCanvasState,
  personalizationSchema,
  type Personalization,
  type StudioCanvasState,
} from "@/lib/domain/design/studio";
import { catalogRenderTransformSchema } from "@/lib/domain/catalog/render-profile";

export class DesignProjectRepositoryError extends Error {
  constructor(
    public readonly code:
      | "PRODUCT_VARIANT_NOT_FOUND"
      | "PROJECT_NOT_FOUND"
      | "VERSION_CONFLICT"
      | "PROJECT_LOCKED"
      | "TEMPLATE_NOT_FOUND"
      | "ENGRAVING_AREA_NOT_FOUND"
      | "PRODUCT_RENDER_NOT_APPROVED"
      | "SAFE_AREA_VIOLATION",
  ) {
    super(code);
  }
}

export type ProjectActor = {
  ownerUserId?: string;
  guestSessionId?: string;
};

export type DesignProjectDto = {
  id: string;
  productVariantId: string;
  templateId: string | null;
  name: string;
  status: DesignStatus;
  latitude: number;
  longitude: number;
  coordinateFormat: ReturnType<typeof toApiCoordinateFormat>;
  formattedCoordinates: string;
  placeProvider: string | null;
  placeProviderId: string | null;
  placeLabel: string | null;
  placeAddress: string | null;
  canvasState: unknown;
  version: number;
  approvedVersion: number | null;
  approvedAt: string | null;
  archivedAt: string | null;
  ownerUserId: string | null;
  updatedAt: string;
};

function serializeProject(project: DesignProject): DesignProjectDto {
  return {
    id: project.id,
    productVariantId: project.productVariantId,
    templateId: project.templateId,
    name: project.name,
    status: project.status,
    latitude: project.latitude.toNumber(),
    longitude: project.longitude.toNumber(),
    coordinateFormat: toApiCoordinateFormat(project.coordinateFormat),
    formattedCoordinates: project.formattedCoordinates,
    placeProvider: project.placeProvider,
    placeProviderId: project.placeProviderId,
    placeLabel: project.placeLabel,
    placeAddress: project.placeAddress,
    canvasState: project.canvasState,
    version: project.version,
    approvedVersion: project.approvedVersion,
    approvedAt: project.approvedAt?.toISOString() ?? null,
    archivedAt: project.archivedAt?.toISOString() ?? null,
    ownerUserId: project.ownerUserId,
    updatedAt: project.updatedAt.toISOString(),
  };
}

function ownershipWhere(actor: ProjectActor): Prisma.DesignProjectWhereInput {
  const ownership: Prisma.DesignProjectWhereInput[] = [];
  if (actor.ownerUserId) ownership.push({ ownerUserId: actor.ownerUserId });
  if (actor.guestSessionId) ownership.push({ guestSessionId: actor.guestSessionId });
  if (ownership.length === 0) return { id: "00000000-0000-0000-0000-000000000000" };
  return { OR: ownership };
}

function projectWhere(input: { tenantId: string; projectId: string; actor: ProjectActor }) {
  return {
    id: input.projectId,
    tenantId: input.tenantId,
    deletedAt: null,
    ...ownershipWhere(input.actor),
  } satisfies Prisma.DesignProjectWhereInput;
}

function isLocked(status: DesignStatus) {
  const lockedStatuses: DesignStatus[] = [DesignStatus.APPROVED, DesignStatus.ORDERED, DesignStatus.ARCHIVED];
  return lockedStatuses.includes(status);
}

async function assertActiveTenantVariant(
  prisma: PrismaClient,
  tenantId: string,
  productVariantId: string,
) {
  const variant = await prisma.productVariant.findFirst({
    where: {
      id: productVariantId,
      isActive: true,
      product: { tenantId, status: "ACTIVE", deletedAt: null },
    },
    select: { id: true },
  });
  if (!variant) throw new DesignProjectRepositoryError("PRODUCT_VARIANT_NOT_FOUND");
}

async function explainFailedMutation(
  prisma: PrismaClient,
  input: { tenantId: string; projectId: string; actor: ProjectActor; expectedVersion: number },
) {
  const visible = await prisma.designProject.findFirst({
    where: projectWhere(input),
    select: { version: true, status: true },
  });
  if (!visible) throw new DesignProjectRepositoryError("PROJECT_NOT_FOUND");
  if (isLocked(visible.status)) throw new DesignProjectRepositoryError("PROJECT_LOCKED");
  throw new DesignProjectRepositoryError("VERSION_CONFLICT");
}

export async function createGuestDesignProject(input: {
  tenantId: string;
  guestSessionId: string;
  project: LocationProjectInput;
}) {
  return withPrisma(async (prisma) => {
    await assertActiveTenantVariant(prisma, input.tenantId, input.project.productVariantId);
    const normalized = normalizeLocationProject(input.project);
    const project = await prisma.designProject.create({
      data: {
        tenantId: input.tenantId,
        guestSessionId: input.guestSessionId,
        productVariantId: normalized.productVariantId,
        name: normalized.name,
        coordinateFormat: normalized.coordinateFormat,
        latitude: normalized.latitude,
        longitude: normalized.longitude,
        formattedCoordinates: normalized.formattedCoordinates,
        placeProvider: normalized.placeProvider,
        placeProviderId: normalized.placeProviderId,
        placeLabel: normalized.placeLabel,
        placeAddress: normalized.placeAddress,
        canvasState: { schemaVersion: 1, step: "location" },
      },
    });
    return serializeProject(project);
  });
}

export async function getOwnedDesignProject(input: {
  tenantId: string;
  projectId: string;
  actor: ProjectActor;
}) {
  const project = await withPrismaRead((prisma) => prisma.designProject.findFirst({ where: projectWhere(input) }));
  return project ? serializeProject(project) : null;
}

export async function updateOwnedDesignLocation(input: {
  tenantId: string;
  projectId: string;
  actor: ProjectActor;
  project: UpdateLocationProjectInput;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    await assertActiveTenantVariant(transaction as PrismaClient, input.tenantId, input.project.productVariantId);
    const normalized = normalizeLocationProject(input.project);
    const result = await transaction.designProject.updateMany({
      where: {
        ...projectWhere(input),
        version: input.project.expectedVersion,
        status: { in: [DesignStatus.DRAFT, DesignStatus.READY_FOR_APPROVAL] },
      },
      data: {
        productVariantId: normalized.productVariantId,
        templateId: null,
        name: normalized.name,
        status: DesignStatus.DRAFT,
        coordinateFormat: normalized.coordinateFormat,
        latitude: normalized.latitude,
        longitude: normalized.longitude,
        formattedCoordinates: normalized.formattedCoordinates,
        placeProvider: normalized.placeProvider,
        placeProviderId: normalized.placeProviderId,
        placeLabel: normalized.placeLabel,
        placeAddress: normalized.placeAddress,
        canvasState: { schemaVersion: 1, step: "location" },
        lastEditedAt: new Date(),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) await explainFailedMutation(transaction as PrismaClient, { ...input, expectedVersion: input.project.expectedVersion });
    await transaction.designElement.deleteMany({ where: { designProjectId: input.projectId } });
    return serializeProject(await transaction.designProject.findUniqueOrThrow({ where: { id: input.projectId } }));
  }));
}

async function loadDesignInputs(
  prisma: PrismaClient,
  input: { tenantId: string; projectId: string; actor: ProjectActor },
  personalization: Personalization,
) {
  const project = await prisma.designProject.findFirst({
    where: projectWhere(input),
    include: {
      productVariant: {
        include: {
          engravingAreas: { where: { position: 0 }, orderBy: { createdAt: "asc" } },
          renderProfiles: {
            where: { status: "APPROVED", storefrontMediaAsset: { status: "READY" } },
            orderBy: { version: "desc" },
            take: 1,
            include: { storefrontMediaAsset: true },
          },
          product: { include: { engravingAreas: { where: { position: 0 }, orderBy: { createdAt: "asc" } }, storefrontLinks: { where: { status: "ACTIVE" }, take: 1 } } },
        },
      },
    },
  });
  if (!project) throw new DesignProjectRepositoryError("PROJECT_NOT_FOUND");
  if (isLocked(project.status)) throw new DesignProjectRepositoryError("PROJECT_LOCKED");

  const template = await prisma.designTemplate.findFirst({
    where: {
      id: personalization.templateId,
      tenantId: input.tenantId,
      status: "ACTIVE",
      deletedAt: null,
      templateProducts: { some: { productId: project.productVariant.productId } },
    },
  });
  const definition = template ? resolveTemplateDefinition(template.canvasDefinition) : null;
  if (!template || !definition) throw new DesignProjectRepositoryError("TEMPLATE_NOT_FOUND");
  const area = project.productVariant.engravingAreas[0] ?? project.productVariant.product.engravingAreas[0];
  if (!area) throw new DesignProjectRepositoryError("ENGRAVING_AREA_NOT_FOUND");
  const renderProfile = project.productVariant.renderProfiles[0];
  const parsedTransform = renderProfile ? catalogRenderTransformSchema.safeParse(renderProfile.transform) : null;
  const imported = project.productVariant.product.storefrontLinks.length > 0;
  if (imported && (!renderProfile || !parsedTransform?.success || !renderProfile.storefrontMediaAsset.publicUrl || !renderProfile.storefrontMediaAsset.checksum)) {
    throw new DesignProjectRepositoryError("PRODUCT_RENDER_NOT_APPROVED");
  }
  const productPreview = renderProfile && parsedTransform?.success && renderProfile.storefrontMediaAsset.publicUrl && renderProfile.storefrontMediaAsset.checksum ? {
    mediaAssetId: renderProfile.storefrontMediaAsset.id,
    checksum: renderProfile.storefrontMediaAsset.checksum,
    imageUrl: renderProfile.storefrontMediaAsset.publicUrl,
    renderProfileId: renderProfile.id,
    renderProfileVersion: renderProfile.version,
    transform: parsedTransform.data,
  } : null;

  const engravingArea = {
    id: area.id,
    name: area.name,
    widthMm: area.widthMm.toNumber(),
    heightMm: area.heightMm.toNumber(),
    marginTopMm: area.marginTopMm.toNumber(),
    marginRightMm: area.marginRightMm.toNumber(),
    marginBottomMm: area.marginBottomMm.toNumber(),
    marginLeftMm: area.marginLeftMm.toNumber(),
  };
  const document = buildDesignDocument({
    template: definition,
    personalization,
    engravingArea,
    formattedCoordinates: project.formattedCoordinates,
    placeLabel: project.placeLabel,
  });
  return { project, template, definition, document, engravingArea, productPreview };
}

export async function saveOwnedDesignPersonalization(input: {
  tenantId: string;
  projectId: string;
  actor: ProjectActor;
  expectedVersion: number;
  personalization: Personalization;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const validated = personalizationSchema.parse(input.personalization);
    const { document } = await loadDesignInputs(transaction as PrismaClient, input, validated);
    const canvasState: StudioCanvasState = { schemaVersion: 2, personalization: validated, document };
    const result = await transaction.designProject.updateMany({
      where: {
        ...projectWhere(input),
        version: input.expectedVersion,
        status: { in: [DesignStatus.DRAFT, DesignStatus.READY_FOR_APPROVAL] },
      },
      data: {
        templateId: validated.templateId,
        canvasState: canvasState as unknown as Prisma.InputJsonValue,
        status: document.fitsSafeArea ? DesignStatus.READY_FOR_APPROVAL : DesignStatus.DRAFT,
        lastEditedAt: new Date(),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) await explainFailedMutation(transaction as PrismaClient, input);

    await transaction.designElement.deleteMany({ where: { designProjectId: input.projectId } });
    if (document.elements.length > 0) {
      await transaction.designElement.createMany({
        data: document.elements.map((element, index) => ({
          designProjectId: input.projectId,
          type: element.type === "coordinates" ? "COORDINATES" : element.type.toUpperCase() as "TEXT" | "ICON" | "DIVIDER",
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
        })),
      });
    }
    return serializeProject(await transaction.designProject.findUniqueOrThrow({ where: { id: input.projectId } }));
  }));
}

export async function approveOwnedDesignProject(input: {
  tenantId: string;
  projectId: string;
  actor: ProjectActor;
  expectedVersion: number;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const current = await transaction.designProject.findFirst({ where: projectWhere(input) });
    if (!current) throw new DesignProjectRepositoryError("PROJECT_NOT_FOUND");
    if (isLocked(current.status)) throw new DesignProjectRepositoryError("PROJECT_LOCKED");
    if (!isStudioCanvasState(current.canvasState) || !current.templateId) {
      throw new DesignProjectRepositoryError("SAFE_AREA_VIOLATION");
    }
    const personalization = personalizationSchema.parse(current.canvasState.personalization);
    const { template, definition, document, engravingArea, productPreview } = await loadDesignInputs(
      transaction as PrismaClient,
      input,
      personalization,
    );
    if (!document.fitsSafeArea) throw new DesignProjectRepositoryError("SAFE_AREA_VIOLATION");

    const approvedAt = new Date();
    const approvedVersion = input.expectedVersion + 1;
    const approvedSnapshot = {
      schemaVersion: 1,
      projectId: current.id,
      projectVersion: approvedVersion,
      approvedAt: approvedAt.toISOString(),
      tenantId: current.tenantId,
      productVariantId: current.productVariantId,
      productPreview,
      template: { id: template.id, slug: template.slug, version: template.version, definition },
      location: {
        latitude: current.latitude.toNumber(),
        longitude: current.longitude.toNumber(),
        coordinateFormat: toApiCoordinateFormat(current.coordinateFormat),
        formattedCoordinates: current.formattedCoordinates,
        placeLabel: current.placeLabel,
      },
      engravingArea,
      personalization,
      document,
    };
    const result = await transaction.designProject.updateMany({
      where: {
        ...projectWhere(input),
        version: input.expectedVersion,
        status: DesignStatus.READY_FOR_APPROVAL,
      },
      data: {
        status: DesignStatus.APPROVED,
        approvedAt,
        approvedVersion,
        approvedSnapshot: approvedSnapshot as Prisma.InputJsonValue,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) await explainFailedMutation(transaction as PrismaClient, input);
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actor.ownerUserId,
        action: "DESIGN_APPROVED",
        entityType: "DesignProject",
        entityId: input.projectId,
        metadata: { approvedVersion },
      },
    });
    return serializeProject(await transaction.designProject.findUniqueOrThrow({ where: { id: input.projectId } }));
  }));
}

export async function duplicateOwnedDesignProject(input: {
  tenantId: string;
  projectId: string;
  actor: ProjectActor;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const source = await transaction.designProject.findFirst({
      where: projectWhere(input),
      include: { elements: { orderBy: { zIndex: "asc" } } },
    });
    if (!source) throw new DesignProjectRepositoryError("PROJECT_NOT_FOUND");
    const sourceIsSafe = isStudioCanvasState(source.canvasState) && source.canvasState.document.fitsSafeArea;
    const duplicate = await transaction.designProject.create({
      data: {
        tenantId: source.tenantId,
        ownerUserId: source.ownerUserId && input.actor.ownerUserId === source.ownerUserId ? source.ownerUserId : null,
        guestSessionId: source.ownerUserId ? null : source.guestSessionId,
        productVariantId: source.productVariantId,
        templateId: source.templateId,
        name: `${source.name.slice(0, 113)} copy`,
        status: source.templateId && sourceIsSafe ? DesignStatus.READY_FOR_APPROVAL : DesignStatus.DRAFT,
        coordinateFormat: source.coordinateFormat,
        latitude: source.latitude,
        longitude: source.longitude,
        formattedCoordinates: source.formattedCoordinates,
        placeProvider: source.placeProvider,
        placeProviderId: source.placeProviderId,
        placeLabel: source.placeLabel,
        placeAddress: source.placeAddress,
        canvasState: source.canvasState as Prisma.InputJsonValue,
        elements: {
          create: source.elements.map((element) => ({
            type: element.type,
            name: element.name,
            content: element.content,
            xMm: element.xMm,
            yMm: element.yMm,
            widthMm: element.widthMm,
            heightMm: element.heightMm,
            rotationDeg: element.rotationDeg,
            zIndex: element.zIndex,
            isLocked: element.isLocked,
            style: element.style as Prisma.InputJsonValue,
          })),
        },
      },
    });
    return serializeProject(duplicate);
  }));
}

export async function archiveOwnedDesignProject(input: {
  tenantId: string;
  projectId: string;
  actor: ProjectActor;
  expectedVersion: number;
}) {
  return withPrisma(async (prisma) => {
    const archivedAt = new Date();
    const result = await prisma.designProject.updateMany({
      where: {
        ...projectWhere(input),
        version: input.expectedVersion,
        status: { not: DesignStatus.ORDERED },
      },
      data: { status: DesignStatus.ARCHIVED, archivedAt, version: { increment: 1 } },
    });
    if (result.count === 0) await explainFailedMutation(prisma, input);
    return serializeProject(await prisma.designProject.findUniqueOrThrow({ where: { id: input.projectId } }));
  });
}

export async function claimGuestDesignProject(input: {
  tenantId: string;
  projectId: string;
  guestSessionId: string;
  ownerUserId: string;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const result = await transaction.designProject.updateMany({
      where: {
        id: input.projectId,
        tenantId: input.tenantId,
        guestSessionId: input.guestSessionId,
        ownerUserId: null,
        deletedAt: null,
      },
      data: { ownerUserId: input.ownerUserId, guestSessionId: null },
    });
    if (result.count === 0) {
      const alreadyClaimed = await transaction.designProject.findFirst({
        where: { id: input.projectId, tenantId: input.tenantId, ownerUserId: input.ownerUserId, deletedAt: null },
      });
      if (alreadyClaimed) return serializeProject(alreadyClaimed);
      throw new DesignProjectRepositoryError("PROJECT_NOT_FOUND");
    }
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.ownerUserId,
        action: "DESIGN_CLAIMED",
        entityType: "DesignProject",
        entityId: input.projectId,
      },
    });
    return serializeProject(await transaction.designProject.findUniqueOrThrow({ where: { id: input.projectId } }));
  }));
}

export async function listUserDesignProjects(tenantId: string, ownerUserId: string) {
  return withPrismaRead(async (prisma) => {
    const projects = await prisma.designProject.findMany({
      where: { tenantId, ownerUserId, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return projects.map(serializeProject);
  });
}
