import "server-only";

import { randomBytes } from "node:crypto";

import { Prisma, ProductStatus } from "@prisma/client";

import { withPrisma, withPrismaRead } from "@/lib/db/client";
import type { DesignTemplateSlug, TemplateDefinition } from "@/lib/domain/design/layout";
import {
  applyTemplateConstraints,
  builtinTemplateDefinition,
  resolveTemplateDefinition,
  type TemplateConstraints,
} from "@/lib/domain/design/template-definition";

/** Upper bound on active templates per tenant, to keep the storefront picker usable. */
export const MAX_ACTIVE_TEMPLATES = 40;

export class DesignTemplateRepositoryError extends Error {
  constructor(public readonly code:
    | "TEMPLATE_NOT_FOUND"
    | "TEMPLATE_VERSION_CONFLICT"
    | "TEMPLATE_DEFINITION_INVALID"
    | "TEMPLATE_LAST_FOR_PRODUCT"
    | "TEMPLATE_USED_BY_AREA"
    | "TEMPLATE_LIMIT_REACHED") {
    super(code);
  }
}

const templateSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  version: true,
  canvasDefinition: true,
  updatedAt: true,
  _count: { select: { templateProducts: true } },
} satisfies Prisma.DesignTemplateSelect;

type TemplateRow = Prisma.DesignTemplateGetPayload<{ select: typeof templateSelect }>;

export type DesignTemplateView = {
  id: string;
  name: string;
  description: string | null;
  version: number;
  definition: TemplateDefinition;
  productCount: number;
  updatedAt: string;
};

function view(row: TemplateRow, definition: TemplateDefinition): DesignTemplateView {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    version: row.version,
    definition,
    productCount: row._count.templateProducts,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const activeWhere = (tenantId: string) => ({ tenantId, status: ProductStatus.ACTIVE, deletedAt: null });

/** Active templates with a usable definition. The tenant comes from the trusted actor. */
export function listDesignTemplates(tenantId: string) {
  return withPrismaRead(async (prisma) => {
    const rows = await prisma.designTemplate.findMany({
      where: activeWhere(tenantId),
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
      select: templateSelect,
    });
    return rows.flatMap((row) => {
      const definition = resolveTemplateDefinition(row.canvasDefinition);
      return definition ? [view(row, definition)] : [];
    });
  });
}

export function createDesignTemplate(input: {
  tenantId: string;
  actorUserId: string;
  layoutKey: DesignTemplateSlug;
  name: string;
  description: string | null;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const active = await transaction.designTemplate.count({ where: activeWhere(input.tenantId) });
    if (active >= MAX_ACTIVE_TEMPLATES) throw new DesignTemplateRepositoryError("TEMPLATE_LIMIT_REACHED");
    const definition = builtinTemplateDefinition(input.layoutKey);
    const row = await transaction.designTemplate.create({
      data: {
        tenantId: input.tenantId,
        createdByUserId: input.actorUserId,
        slug: `custom-${randomBytes(6).toString("hex")}`,
        name: input.name,
        description: input.description,
        version: 1,
        status: ProductStatus.ACTIVE,
        canvasDefinition: definition as unknown as Prisma.InputJsonObject,
      },
      select: templateSelect,
    });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "DESIGN_TEMPLATE_CREATED",
        entityType: "DesignTemplate",
        entityId: row.id,
        metadata: { layoutKey: input.layoutKey, version: 1 },
      },
    });
    return view(row, definition);
  }));
}

async function loadActive(transaction: Prisma.TransactionClient, tenantId: string, templateId: string) {
  const row = await transaction.designTemplate.findFirst({
    where: { ...activeWhere(tenantId), id: templateId },
    select: templateSelect,
  });
  if (!row) throw new DesignTemplateRepositoryError("TEMPLATE_NOT_FOUND");
  return row;
}

/**
 * Applies new constraints and bumps the version. Approved designs keep the definition
 * they were approved against in their snapshot, so editing never changes an order.
 */
export function updateDesignTemplate(input: {
  tenantId: string;
  actorUserId: string;
  templateId: string;
  expectedVersion: number;
  constraints: TemplateConstraints;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const row = await loadActive(transaction, input.tenantId, input.templateId);
    if (row.version !== input.expectedVersion) throw new DesignTemplateRepositoryError("TEMPLATE_VERSION_CONFLICT");
    const current = resolveTemplateDefinition(row.canvasDefinition);
    if (!current) throw new DesignTemplateRepositoryError("TEMPLATE_DEFINITION_INVALID");
    const next = applyTemplateConstraints(current, input.constraints);
    const updated = await transaction.designTemplate.updateMany({
      where: { ...activeWhere(input.tenantId), id: row.id, version: input.expectedVersion },
      data: {
        name: input.constraints.name,
        description: input.constraints.description,
        canvasDefinition: next as unknown as Prisma.InputJsonObject,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) throw new DesignTemplateRepositoryError("TEMPLATE_VERSION_CONFLICT");
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "DESIGN_TEMPLATE_UPDATED",
        entityType: "DesignTemplate",
        entityId: row.id,
        metadata: { fromVersion: input.expectedVersion, toVersion: input.expectedVersion + 1 },
      },
    });
    return view(await loadActive(transaction, input.tenantId, row.id), next);
  }));
}

/**
 * Archives a template and removes it from products. Refused when a product would be
 * left with no active template, since its storefront block would stop working.
 */
export function archiveDesignTemplate(input: {
  tenantId: string;
  actorUserId: string;
  templateId: string;
  expectedVersion: number;
}) {
  return withPrisma((prisma) => prisma.$transaction(async (transaction) => {
    const row = await loadActive(transaction, input.tenantId, input.templateId);
    if (row.version !== input.expectedVersion) throw new DesignTemplateRepositoryError("TEMPLATE_VERSION_CONFLICT");
    const links = await transaction.templateProduct.findMany({
      where: { templateId: row.id, product: { tenantId: input.tenantId } },
      select: {
        product: {
          select: {
            templateProducts: {
              where: { templateId: { not: row.id }, template: activeWhere(input.tenantId) },
              select: { templateId: true },
              take: 1,
            },
          },
        },
      },
    });
    if (links.some((link) => link.product.templateProducts.length === 0)) {
      throw new DesignTemplateRepositoryError("TEMPLATE_LAST_FOR_PRODUCT");
    }
    // An additional engraving area uses exactly one template; archiving it would hide
    // that area from shoppers (or take the product offline if the area is required).
    const areaUse = await transaction.engravingArea.count({
      where: { designTemplateId: row.id, product: { tenantId: input.tenantId } },
    });
    if (areaUse > 0) throw new DesignTemplateRepositoryError("TEMPLATE_USED_BY_AREA");
    const archived = await transaction.designTemplate.updateMany({
      where: { ...activeWhere(input.tenantId), id: row.id, version: input.expectedVersion },
      data: { status: ProductStatus.ARCHIVED },
    });
    if (archived.count !== 1) throw new DesignTemplateRepositoryError("TEMPLATE_VERSION_CONFLICT");
    await transaction.templateProduct.deleteMany({ where: { templateId: row.id } });
    await transaction.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: "DESIGN_TEMPLATE_ARCHIVED",
        entityType: "DesignTemplate",
        entityId: row.id,
        metadata: { version: row.version, removedFromProducts: links.length },
      },
    });
    return { id: row.id, archived: true as const };
  }));
}
