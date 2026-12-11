// Database smoke test for merchant-editable design templates: starter seeding,
// constraint edits with optimistic versions, tenant isolation, custom templates, and
// the archive guard that keeps every product with at least one template.
// Builds its own tenants and products, then removes them.
//
//   DATABASE_URL=postgresql://... npm run test:design-templates-db
import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import { prismaPgConfig } from "@/lib/db/connection";

config({ path: ".env.local", quiet: true });
config({ quiet: true });
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("A database connection is required for the design template smoke test.");

const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });
const runId = crypto.randomUUID().slice(0, 8);
const { ensureShopifyCalibrationDefaults } = await import("@/lib/db/shopify-merchant-repository");
const {
  archiveDesignTemplate,
  createDesignTemplate,
  DesignTemplateRepositoryError,
  listDesignTemplates,
  updateDesignTemplate,
} = await import("@/lib/db/design-template-repository");
const { resolveTemplateDefinition } = await import("@/lib/domain/design/template-definition");
const { buildDesignDocument } = await import("@/lib/domain/design/build-document");
const { defaultPersonalization } = await import("@/lib/domain/design/studio");

const tenantIds: string[] = [];

async function rejects(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (error: unknown) => error instanceof DesignTemplateRepositoryError && error.code === code);
}

try {
  const tenant = await prisma.tenant.create({ data: { slug: `tpl-smoke-${runId}`, name: "Template smoke" } });
  const other = await prisma.tenant.create({ data: { slug: `tpl-smoke-other-${runId}`, name: "Other" } });
  tenantIds.push(tenant.id, other.id);
  const user = await prisma.user.create({ data: { email: `tpl-smoke-${runId}@example.test` } });

  // 1. Starters are seeded once, as stored definitions.
  await ensureShopifyCalibrationDefaults(tenant.id);
  const seeded = await listDesignTemplates(tenant.id);
  assert.equal(seeded.length, 6);
  const names = seeded.find((template) => template.definition.layoutKey === "coordinates-with-names");
  const minimal = seeded.find((template) => template.definition.layoutKey === "minimal-coordinates");
  assert.ok(names && minimal);
  assert.equal(names.version, 1);
  assert.deepEqual(names.definition.fields.primaryText, { label: "Names or initials", maxLength: 40, required: true, uppercase: false });

  // 2. Editing constraints bumps the version; a stale version and another tenant are refused.
  const constraints = {
    name: "Couple",
    description: "Two names above the coordinates.",
    fields: { primaryText: { label: "Couple", maxLength: 12, required: true, uppercase: true } },
    fonts: ["sans" as const, "serif" as const],
    defaultFont: "sans" as const,
    minTextHeightMm: 0.8,
  };
  const edited = await updateDesignTemplate({
    tenantId: tenant.id,
    actorUserId: user.id,
    templateId: names.id,
    expectedVersion: 1,
    constraints,
  });
  assert.equal(edited.version, 2);
  assert.equal(edited.name, "Couple");
  assert.equal(edited.definition.fields.primaryText?.maxLength, 12);
  assert.deepEqual(edited.definition.lines, names.definition.lines, "constraint edits never change the layout lines");
  await rejects(updateDesignTemplate({
    tenantId: tenant.id, actorUserId: user.id, templateId: names.id, expectedVersion: 1, constraints,
  }), "TEMPLATE_VERSION_CONFLICT");
  await rejects(updateDesignTemplate({
    tenantId: other.id, actorUserId: user.id, templateId: names.id, expectedVersion: 2, constraints,
  }), "TEMPLATE_NOT_FOUND");
  await assert.rejects(updateDesignTemplate({
    tenantId: tenant.id,
    actorUserId: user.id,
    templateId: names.id,
    expectedVersion: 2,
    constraints: { ...constraints, fields: { primaryText: { ...constraints.fields.primaryText, maxLength: 41 } } },
  }), { name: "ZodError" });

  // The stored definition drives layout: uppercase and the merchant's label.
  const row = await prisma.designTemplate.findUniqueOrThrow({ where: { id: names.id } });
  const definition = resolveTemplateDefinition(row.canvasDefinition);
  assert.ok(definition);
  const document = buildDesignDocument({
    template: definition,
    personalization: { ...defaultPersonalization(names.id), primaryText: "m + a", fontFamily: "sans" },
    engravingArea: { id: crypto.randomUUID(), name: "Front", widthMm: 50, heightMm: 28, marginTopMm: 2, marginRightMm: 2, marginBottomMm: 2, marginLeftMm: 2 },
    formattedCoordinates: "40.712800° N, 74.006000° W",
  });
  assert.equal(document.elements.find((element) => element.id === "names")?.content, "M + A");
  assert.equal(document.elements.find((element) => element.id === "names")?.role, "Couple");

  // 3. Re-seeding after an edit does not recreate the starter.
  await ensureShopifyCalibrationDefaults(tenant.id);
  assert.equal(await prisma.designTemplate.count({ where: { tenantId: tenant.id, slug: "coordinates-with-names" } }), 1);
  assert.equal((await listDesignTemplates(tenant.id)).length, 6);

  // 4. Custom templates start from a built-in layout under a generated slug.
  const custom = await createDesignTemplate({
    tenantId: tenant.id,
    actorUserId: user.id,
    layoutKey: "coordinates-with-date",
    name: "Wedding date",
    description: null,
  });
  assert.equal(custom.version, 1);
  assert.deepEqual(Object.keys(custom.definition.fields), ["dateText"]);
  const customRow = await prisma.designTemplate.findUniqueOrThrow({ where: { id: custom.id } });
  assert.match(customRow.slug, /^custom-[a-f0-9]{12}$/);
  assert.equal((await listDesignTemplates(tenant.id)).length, 7);
  assert.equal((await listDesignTemplates(other.id)).length, 0);

  // 5. Archive guard: a product's only template cannot be archived; others can.
  const soloProduct = await prisma.product.create({
    data: { tenantId: tenant.id, slug: `solo-${runId}`, name: "Solo", sku: `SOLO-${runId}`, basePriceCents: 2500 },
  });
  const pairProduct = await prisma.product.create({
    data: { tenantId: tenant.id, slug: `pair-${runId}`, name: "Pair", sku: `PAIR-${runId}`, basePriceCents: 2500 },
  });
  await prisma.templateProduct.createMany({
    data: [
      { templateId: custom.id, productId: soloProduct.id, sortOrder: 0 },
      { templateId: names.id, productId: pairProduct.id, sortOrder: 0 },
      { templateId: minimal.id, productId: pairProduct.id, sortOrder: 1 },
    ],
  });
  await rejects(archiveDesignTemplate({
    tenantId: tenant.id, actorUserId: user.id, templateId: custom.id, expectedVersion: 1,
  }), "TEMPLATE_LAST_FOR_PRODUCT");
  await rejects(archiveDesignTemplate({
    tenantId: tenant.id, actorUserId: user.id, templateId: minimal.id, expectedVersion: 2,
  }), "TEMPLATE_VERSION_CONFLICT");
  await archiveDesignTemplate({ tenantId: tenant.id, actorUserId: user.id, templateId: minimal.id, expectedVersion: 1 });
  assert.equal((await prisma.designTemplate.findUniqueOrThrow({ where: { id: minimal.id } })).status, "ARCHIVED");
  assert.deepEqual(
    (await prisma.templateProduct.findMany({ where: { productId: pairProduct.id } })).map((link) => link.templateId),
    [names.id],
  );
  assert.equal((await listDesignTemplates(tenant.id)).length, 6);
  // Now names is the pair product's only template, so it is guarded too.
  await rejects(archiveDesignTemplate({
    tenantId: tenant.id, actorUserId: user.id, templateId: names.id, expectedVersion: 2,
  }), "TEMPLATE_LAST_FOR_PRODUCT");
  // Re-seeding does not bring an archived starter back.
  await ensureShopifyCalibrationDefaults(tenant.id);
  assert.equal(await prisma.designTemplate.count({ where: { tenantId: tenant.id, slug: "minimal-coordinates" } }), 1);

  const actions = (await prisma.auditLog.findMany({ where: { tenantId: tenant.id }, select: { action: true } }))
    .map((entry) => entry.action)
    .sort();
  assert.deepEqual(actions, ["DESIGN_TEMPLATE_ARCHIVED", "DESIGN_TEMPLATE_CREATED", "DESIGN_TEMPLATE_UPDATED"]);

  console.log(JSON.stringify({ passed: true, cases: 5, runId }));
} finally {
  for (const id of tenantIds) {
    await prisma.$transaction([
      prisma.designTemplate.deleteMany({ where: { tenantId: id } }),
      prisma.product.deleteMany({ where: { tenantId: id } }),
      prisma.material.deleteMany({ where: { tenantId: id } }),
      prisma.auditLog.deleteMany({ where: { tenantId: id } }),
      prisma.tenant.delete({ where: { id } }),
    ]);
  }
  await prisma.user.deleteMany({ where: { email: `tpl-smoke-${runId}@example.test` } });
  await prisma.$disconnect();
}
