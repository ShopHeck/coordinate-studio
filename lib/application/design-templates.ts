import "server-only";

import { z } from "zod";

import {
  archiveDesignTemplate,
  createDesignTemplate,
  DesignTemplateRepositoryError,
  listDesignTemplates,
  updateDesignTemplate,
} from "@/lib/db/design-template-repository";
import {
  templateCreateSchema,
  templateLayoutNames,
  templateUpdateSchema,
} from "@/lib/domain/design/template-definition";
import { templateSlugs } from "@/lib/domain/design/layout";
import { storefrontCatalogAccessErrorResponse } from "@/lib/security/storefront-catalog-access";
import type { StaffActor } from "@/lib/security/staff-access";

export const designTemplateHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

const templateIdSchema = z.string().uuid();
const expectedVersionSchema = z.coerce.number().int().positive();

const layouts = templateSlugs.map((key) => ({ key, name: templateLayoutNames[key] }));

export async function readDesignTemplates(actor: Pick<StaffActor, "tenantId">) {
  return { templates: await listDesignTemplates(actor.tenantId), layouts };
}

export async function createMerchantDesignTemplate(actor: StaffActor, rawInput: unknown) {
  const input = templateCreateSchema.parse(rawInput);
  return createDesignTemplate({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    layoutKey: input.layoutKey,
    name: input.name,
    description: input.description ?? null,
  });
}

export async function updateMerchantDesignTemplate(actor: StaffActor, templateId: string, rawInput: unknown) {
  const { expectedVersion, ...constraints } = templateUpdateSchema.parse(rawInput);
  return updateDesignTemplate({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    templateId: templateIdSchema.parse(templateId),
    expectedVersion,
    constraints,
  });
}

export async function archiveMerchantDesignTemplate(actor: StaffActor, templateId: string, expectedVersion: unknown) {
  return archiveDesignTemplate({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    templateId: templateIdSchema.parse(templateId),
    expectedVersion: expectedVersionSchema.parse(expectedVersion),
  });
}

const repositoryStatus: Record<DesignTemplateRepositoryError["code"], number> = {
  TEMPLATE_NOT_FOUND: 404,
  TEMPLATE_VERSION_CONFLICT: 409,
  TEMPLATE_DEFINITION_INVALID: 422,
  TEMPLATE_LAST_FOR_PRODUCT: 409,
  TEMPLATE_USED_BY_AREA: 409,
  TEMPLATE_LIMIT_REACHED: 422,
};

export function designTemplateErrorResponse(error: unknown) {
  const accessError = storefrontCatalogAccessErrorResponse(error, designTemplateHeaders);
  if (accessError) return accessError;
  if (error instanceof z.ZodError) {
    return Response.json(
      { error: { code: "INVALID_DESIGN_TEMPLATE", issues: error.issues.slice(0, 10).map((issue) => ({ path: issue.path.join("."), message: issue.message })) } },
      { status: 400, headers: designTemplateHeaders },
    );
  }
  if (error instanceof DesignTemplateRepositoryError) {
    return Response.json({ error: { code: error.code } }, { status: repositoryStatus[error.code], headers: designTemplateHeaders });
  }
  console.error("design_templates.failed", { error: error instanceof Error ? error.name : "UnknownError" });
  return Response.json({ error: { code: "DESIGN_TEMPLATES_UNAVAILABLE" } }, { status: 503, headers: designTemplateHeaders });
}
