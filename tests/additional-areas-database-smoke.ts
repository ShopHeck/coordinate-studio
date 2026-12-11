// Database smoke test for additional engraving areas (the back of a pendant): the
// merchant calibration save, the storefront session view, server-side approval with
// required and optional areas, the immutable snapshot, cart properties, the
// multi-area production file, and the template archive guard.
// Builds its own tenant, connection, and product, then removes them.
//
//   DATABASE_URL=postgresql://... npm run test:additional-areas-db
import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import { prismaPgConfig } from "@/lib/db/connection";
import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";

config({ path: ".env.local", quiet: true });
config({ quiet: true });
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("A database connection is required for the additional areas smoke test.");
process.env.SESSION_HASH_SECRET ||= "additional-areas-smoke-secret-0123456789abcdef";

const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });
const runId = crypto.randomUUID().slice(0, 8);
const { saveStorefrontVariantCalibration, StorefrontCalibrationRepositoryError } = await import("@/lib/db/storefront-repository");
const { startStorefrontDesignSession, approveStorefrontDesign, StorefrontDesignRepositoryError } = await import("@/lib/db/storefront-design-repository");
const { archiveDesignTemplate } = await import("@/lib/db/design-template-repository");
const { approvedDesignSnapshotSchema } = await import("@/lib/domain/production/snapshot");
const { generateProductionSvg } = await import("@/lib/domain/production/svg");

let tenantId: string | null = null;

async function rejects(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (error: unknown) => {
    assert.equal((error as { code?: string }).code, code);
    return true;
  });
}

try {
  const tenant = await prisma.tenant.create({ data: { slug: `areas-smoke-${runId}`, name: "Areas smoke" } });
  tenantId = tenant.id;
  const user = await prisma.user.create({ data: { email: `areas-smoke-${runId}@example.test` } });
  const shopDomain = `areas-smoke-${runId}.myshopify.com`;
  const connection = await prisma.storefrontConnection.create({
    data: {
      tenantId: tenant.id,
      shopDomain,
      accessTokenCiphertext: "smoke",
      scopes: ["read_products"],
      apiVersion: "2026-07",
      syncPolicy: { schemaVersion: 1 },
    },
  });
  const material = await prisma.material.create({ data: { tenantId: tenant.id, name: "Steel", code: `STEEL-${runId}` } });
  const product = await prisma.product.create({
    data: { tenantId: tenant.id, slug: `pendant-${runId}`, name: "Pendant", sku: `PEN-${runId}`, basePriceCents: 4500 },
  });
  const variant = await prisma.productVariant.create({
    data: { productId: product.id, sku: `PEN-${runId}-1`, name: "Silver", priceCents: 4500 },
  });
  await prisma.storefrontProductLink.create({
    data: { tenantId: tenant.id, connectionId: connection.id, productId: product.id, externalProductId: "gid://shopify/Product/770001" },
  });
  await prisma.storefrontVariantLink.create({
    data: { tenantId: tenant.id, connectionId: connection.id, productVariantId: variant.id, externalVariantId: "gid://shopify/ProductVariant/770002" },
  });
  const media = await prisma.storefrontMediaAsset.create({
    data: {
      tenantId: tenant.id,
      connectionId: connection.id,
      productId: product.id,
      externalMediaId: "gid://shopify/MediaImage/770003",
      sourceUrl: "https://cdn.example.test/pendant.png",
      publicUrl: "https://cdn.example.test/pendant.png",
      storagePath: `${runId}/pendant.png`,
      contentType: "image/png",
      checksum: "a".repeat(64),
      widthPx: 900,
      heightPx: 900,
      status: "READY",
    },
  });
  const draft = await prisma.productRenderProfile.create({
    data: { tenantId: tenant.id, productId: product.id, productVariantId: variant.id, storefrontMediaAssetId: media.id },
  });
  const template = (slug: "minimal-coordinates" | "names-and-date" | "short-message", name: string) => prisma.designTemplate.create({
    data: { tenantId: tenant.id, slug: `${slug}-${runId}`, name, status: "ACTIVE", canvasDefinition: builtinTemplateDefinition(slug) },
  });
  const front = await template("minimal-coordinates", "Coordinates");
  const names = await template("names-and-date", "Names and Date");
  const message = await template("short-message", "Short Message");

  const calibration = {
    profileId: draft.id,
    expectedUpdatedAt: draft.updatedAt.toISOString(),
    storefrontMediaAssetId: media.id,
    materialId: material.id,
    templateIds: [front.id],
    engravingArea: { name: "Front", widthMm: 38, heightMm: 8, marginTopMm: 1, marginRightMm: 1, marginBottomMm: 1, marginLeftMm: 1 },
    additionalAreas: [
      { name: "Back", widthMm: 30, heightMm: 12, marginTopMm: 1, marginRightMm: 1, marginBottomMm: 1, marginLeftMm: 1, templateId: names.id, required: true },
      { name: "Clasp", widthMm: 12, heightMm: 4, marginTopMm: 0.5, marginRightMm: 0.5, marginBottomMm: 0.5, marginLeftMm: 0.5, templateId: message.id, required: false },
    ],
    transform: { schemaVersion: 1 as const, imageFit: "contain" as const, overlay: { leftPercent: 20, topPercent: 40, widthPercent: 60, heightPercent: 16, rotateDeg: 0 } },
    calibrationNotes: null,
  };
  const save = (override: Partial<typeof calibration>) => saveStorefrontVariantCalibration({
    tenantId: tenant.id,
    actorUserId: user.id,
    productVariantId: variant.id,
    calibration: { ...calibration, ...override },
  });

  // 1. Calibration: template roles are enforced both ways.
  await rejects(save({ templateIds: [names.id] }), "STOREFRONT_TEMPLATE_INCOMPATIBLE");
  await rejects(save({ additionalAreas: [{ ...calibration.additionalAreas[0], templateId: front.id }] }), "STOREFRONT_TEMPLATE_INCOMPATIBLE");
  const foreign = await prisma.designTemplate.create({
    data: { tenantId: (await prisma.tenant.create({ data: { slug: `areas-other-${runId}`, name: "Other" } })).id, slug: `x-${runId}`, name: "X", status: "ACTIVE", canvasDefinition: builtinTemplateDefinition("short-message") },
  });
  await rejects(save({ additionalAreas: [{ ...calibration.additionalAreas[0], templateId: foreign.id }] }), "STOREFRONT_TEMPLATE_NOT_FOUND");
  await prisma.designTemplate.delete({ where: { id: foreign.id } });
  await prisma.tenant.delete({ where: { id: foreign.tenantId } });
  assert.ok(StorefrontCalibrationRepositoryError);

  await save({});
  const areas = await prisma.engravingArea.findMany({ where: { productVariantId: variant.id }, orderBy: { position: "asc" } });
  assert.deepEqual(areas.map((area) => [area.position, area.name, area.required]), [[0, "Front", false], [1, "Back", true], [2, "Clasp", false]]);
  const backId = areas[1].id;

  // Re-saving keeps area ids by position and removes areas no longer listed.
  const reloaded = await prisma.productRenderProfile.findUniqueOrThrow({ where: { id: draft.id } });
  await save({ expectedUpdatedAt: reloaded.updatedAt.toISOString(), additionalAreas: [calibration.additionalAreas[0]] });
  const afterTrim = await prisma.engravingArea.findMany({ where: { productVariantId: variant.id }, orderBy: { position: "asc" } });
  assert.deepEqual(afterTrim.map((area) => area.id), [areas[0].id, backId]);
  const reloaded2 = await prisma.productRenderProfile.findUniqueOrThrow({ where: { id: draft.id } });
  await save({ expectedUpdatedAt: reloaded2.updatedAt.toISOString() });
  const clasp = await prisma.engravingArea.findFirstOrThrow({ where: { productVariantId: variant.id, position: 2 } });

  // Publish for the storefront (approval itself is covered elsewhere).
  await prisma.productRenderProfile.update({ where: { id: draft.id }, data: { status: "APPROVED", approvedAt: new Date(), approvedByUserId: user.id } });
  await prisma.product.update({ where: { id: product.id }, data: { status: "ACTIVE" } });

  // 2. The storefront session lists the extra areas with their own templates.
  const started = await startStorefrontDesignSession({ shopDomain, productId: "770001", variantId: "770002" });
  assert.deepEqual(started.product.templates.map((item) => item.id), [front.id]);
  assert.deepEqual(started.product.additionalAreas.map((area) => [area.engravingArea.name, area.required, area.template.id]), [
    ["Back", true, names.id],
    ["Clasp", false, message.id],
  ]);

  const design = (areas: Array<Record<string, string>>) => ({
    sessionId: started.session.id,
    sessionToken: started.session.accessToken,
    location: { latitude: 40.7128, longitude: -74.006, coordinateFormat: "cardinal" as const, placeLabel: "New York" },
    personalization: {
      templateId: front.id,
      primaryText: "",
      secondaryText: "",
      dateText: "",
      message: "",
      fontFamily: "serif" as const,
      alignment: "center" as const,
      fontScale: 1,
      letterSpacingMm: 0.04,
    },
    areas: areas.map((area) => ({ primaryText: "", dateText: "", message: "", fontFamily: "serif" as const, ...area })) as never,
    confirmation: { spelling: true as const, location: true as const, production: true as const },
  });

  // 3. Approval: the required back must be filled; unknown areas and overflow are refused.
  await rejects(approveStorefrontDesign({ shopDomain, design: design([]) }), "STOREFRONT_AREA_REQUIRED");
  await rejects(approveStorefrontDesign({ shopDomain, design: design([{ areaId: crypto.randomUUID(), primaryText: "X" }]) }), "STOREFRONT_TEMPLATE_UNAVAILABLE");
  await rejects(approveStorefrontDesign({
    shopDomain,
    design: design([{ areaId: backId, primaryText: "M + A", dateText: "12.10.2022" }, { areaId: clasp.id, message: "W".repeat(60) }]),
  }), "STOREFRONT_DESIGN_UNSAFE");
  assert.ok(StorefrontDesignRepositoryError);

  // Optional clasp left empty is skipped; the back is laid out by the server.
  const approved = await approveStorefrontDesign({
    shopDomain,
    design: design([{ areaId: backId, primaryText: "M + A", dateText: "12.10.2022", message: "ignored" }, { areaId: clasp.id }]),
  });
  assert.equal(approved.cart.properties.Back, "M + A · 12.10.2022");
  assert.equal(approved.cart.properties.Clasp, undefined);

  const project = await prisma.designProject.findFirstOrThrow({ where: { tenantId: tenant.id } });
  const snapshot = approvedDesignSnapshotSchema.parse(project.approvedSnapshot);
  assert.equal(snapshot.additionalAreas?.length, 1);
  const back = snapshot.additionalAreas![0];
  assert.equal(back.engravingArea.id, backId);
  assert.equal(back.template.id, names.id);
  assert.equal(back.personalization.message, "", "fields the template does not collect are dropped");
  assert.deepEqual(back.document.elements.map((element) => element.content), ["M + A", "12.10.2022"]);

  // Replaying the approval returns the same cart lines, area included.
  const replay = await approveStorefrontDesign({
    shopDomain,
    design: design([{ areaId: backId, primaryText: "Different" }]),
  });
  assert.equal(replay.designReference, approved.designReference);
  assert.equal(replay.cart.properties.Back, "M + A · 12.10.2022");

  // 4. One production file, primary area first, then the back.
  const svg = generateProductionSvg(snapshot, "Order smoke");
  assert.match(svg, /width="73mm" height="12mm"/);
  assert.match(svg, /<g id="area-2" transform="translate\(43 0\)"><title>Back<\/title>/);

  // 5. Templates used by an area cannot be archived out from under it.
  const namesRow = await prisma.designTemplate.findUniqueOrThrow({ where: { id: names.id } });
  await rejects(archiveDesignTemplate({ tenantId: tenant.id, actorUserId: user.id, templateId: names.id, expectedVersion: namesRow.version }), "TEMPLATE_USED_BY_AREA");

  console.log(JSON.stringify({ passed: true, cases: 5, runId }));
} finally {
  if (tenantId) {
    const id = tenantId;
    await prisma.$transaction([
      prisma.storefrontDesignSession.deleteMany({ where: { tenantId: id } }),
      prisma.designProject.deleteMany({ where: { tenantId: id } }),
      prisma.guestSession.deleteMany({ where: { tenantId: id } }),
      prisma.productRenderProfile.deleteMany({ where: { tenantId: id } }),
      prisma.storefrontMediaAsset.deleteMany({ where: { tenantId: id } }),
      prisma.storefrontVariantLink.deleteMany({ where: { tenantId: id } }),
      prisma.storefrontProductLink.deleteMany({ where: { tenantId: id } }),
      prisma.product.deleteMany({ where: { tenantId: id } }),
      prisma.designTemplate.deleteMany({ where: { tenantId: id } }),
      prisma.material.deleteMany({ where: { tenantId: id } }),
      prisma.auditLog.deleteMany({ where: { tenantId: id } }),
      prisma.storefrontConnection.deleteMany({ where: { tenantId: id } }),
      prisma.tenant.delete({ where: { id } }),
      prisma.user.deleteMany({ where: { email: `areas-smoke-${runId}@example.test` } }),
    ]);
  }
  await prisma.$disconnect();
}
