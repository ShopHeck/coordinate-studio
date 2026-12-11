// Database smoke test for the personalization fee backstop in paid-order ingest,
// the fee settings repository, and the order-proof lookups (buyer and admin).
// Builds its own tenant, connection, product, and approved storefront designs,
// then removes them.
//
//   DATABASE_URL=postgresql://... npm run test:personalization-fee-db
import assert from "node:assert/strict";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import { prismaPgConfig } from "@/lib/db/connection";
import { builtinTemplateDefinition } from "@/lib/domain/design/template-definition";

config({ path: ".env.local", quiet: true });
config({ quiet: true });
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("A database connection is required for the personalization fee smoke test.");

const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });
const runId = crypto.randomUUID().slice(0, 8);
const { processShopifyPaidOrder } = await import("@/lib/db/shopify-order-repository");
const { getPersonalizationFee, setPersonalizationFee } = await import("@/lib/db/storefront-fee-repository");
const { buildDesignDocument } = await import("@/lib/domain/design/build-document");
const { defaultPersonalization } = await import("@/lib/domain/design/studio");
const { approvedDesignSnapshotSchema } = await import("@/lib/domain/production/snapshot");
const { findAdminOrderDesignProofs, findBuyerDesignProofs, loadDesignProofSnapshot } = await import("@/lib/db/design-proof-repository");
const { generateCustomerProofSvg } = await import("@/lib/domain/storefront/design-proof");

const FEE_VARIANT = "gid://shopify/ProductVariant/990001";
const EXTERNAL_PRODUCT = "gid://shopify/Product/880001";
const EXTERNAL_VARIANT = "gid://shopify/ProductVariant/880002";
let tenantId: string | null = null;

async function approvedDesign(input: {
  tenantId: string;
  connectionId: string;
  shopDomain: string;
  productId: string;
  productVariantId: string;
  templateId: string;
  area: { id: string; name: string; widthMm: number; heightMm: number; marginTopMm: number; marginRightMm: number; marginBottomMm: number; marginLeftMm: number };
  fee: boolean;
  suffix: string;
}) {
  const projectId = crypto.randomUUID();
  const personalization = defaultPersonalization(input.templateId);
  const formattedCoordinates = "40.712800° N, 74.006000° W";
  const document = buildDesignDocument({
    template: builtinTemplateDefinition("minimal-coordinates"),
    personalization,
    engravingArea: input.area,
    formattedCoordinates,
    placeLabel: "New York",
  });
  assert.equal(document.fitsSafeArea, true);
  const approvedAt = new Date();
  const snapshot = approvedDesignSnapshotSchema.parse({
    schemaVersion: 2,
    projectId,
    projectVersion: 1,
    approvedAt: approvedAt.toISOString(),
    tenantId: input.tenantId,
    productVariantId: input.productVariantId,
    storefrontBinding: {
      provider: "SHOPIFY",
      shopDomain: input.shopDomain,
      connectionId: input.connectionId,
      externalProductId: EXTERNAL_PRODUCT,
      externalVariantId: EXTERNAL_VARIANT,
      ...(input.fee ? { personalizationFee: { externalVariantId: FEE_VARIANT } } : {}),
    },
    template: { id: input.templateId, slug: "minimal-coordinates", version: 1 },
    location: {
      latitude: 40.7128,
      longitude: -74.006,
      coordinateFormat: "cardinal",
      formattedCoordinates,
      placeLabel: "New York",
    },
    engravingArea: input.area,
    personalization,
    document,
  });
  await prisma.designProject.create({
    data: {
      id: projectId,
      tenantId: input.tenantId,
      productVariantId: input.productVariantId,
      templateId: input.templateId,
      name: "New York",
      status: "APPROVED",
      latitude: 40.7128,
      longitude: -74.006,
      formattedCoordinates,
      canvasState: { schemaVersion: 2 },
      approvedAt,
      approvedVersion: 1,
      approvedSnapshot: snapshot as object,
    },
  });
  const designReference = `csd_${input.suffix.padEnd(40, "x")}`;
  await prisma.storefrontDesignSession.create({
    data: {
      tenantId: input.tenantId,
      connectionId: input.connectionId,
      productId: input.productId,
      productVariantId: input.productVariantId,
      designProjectId: projectId,
      externalProductId: EXTERNAL_PRODUCT,
      externalVariantId: EXTERNAL_VARIANT,
      accessTokenHash: crypto.randomUUID().replaceAll("-", "").padEnd(64, "0"),
      designReference,
      status: "APPROVED",
      expiresAt: new Date(Date.now() + 3_600_000),
      approvedAt,
    },
  });
  return designReference;
}

function order(suffix: string, lines: Array<{ ref?: string; variant: string; quantity: number }>) {
  const stamp = `${Date.now()}`;
  return {
    externalOrderId: `gid://shopify/Order/${stamp}${suffix}`,
    externalOrderLabel: `#FEE-${runId}-${suffix}`,
    currency: "USD",
    subtotalCents: 5000,
    totalCents: 5000,
    financialStatus: "paid",
    processedAt: new Date(),
    lines: lines.map((line, index) => ({
      externalLineItemId: `gid://shopify/LineItem/${stamp}${suffix}${index}`,
      externalProductId: line.variant === FEE_VARIANT ? "gid://shopify/Product/990000" : EXTERNAL_PRODUCT,
      externalVariantId: line.variant,
      quantity: line.quantity,
      unitPriceCents: line.variant === FEE_VARIANT ? 900 : 2500,
      hasDesignProperty: Boolean(line.ref),
      designReference: line.ref ?? null,
      designReferenceValid: Boolean(line.ref),
    })),
  };
}

try {
  const tenant = await prisma.tenant.create({ data: { slug: `fee-smoke-${runId}`, name: "Fee smoke" } });
  tenantId = tenant.id;
  const user = await prisma.user.create({ data: { email: `fee-smoke-${runId}@example.test` } });
  const shopDomain = `fee-smoke-${runId}.myshopify.com`;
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
  const product = await prisma.product.create({
    data: { tenantId: tenant.id, slug: `bar-${runId}`, name: "Bar necklace", sku: `BAR-${runId}`, basePriceCents: 2500 },
  });
  const variant = await prisma.productVariant.create({
    data: { productId: product.id, sku: `BAR-${runId}-1`, name: "Gold", priceCents: 2500 },
  });
  const areaRow = await prisma.engravingArea.create({
    data: {
      productId: product.id,
      productVariantId: variant.id,
      widthMm: 38,
      heightMm: 8,
      marginTopMm: 1,
      marginRightMm: 1.5,
      marginBottomMm: 1,
      marginLeftMm: 1.5,
    },
  });
  const area = {
    id: areaRow.id,
    name: "Primary",
    widthMm: 38,
    heightMm: 8,
    marginTopMm: 1,
    marginRightMm: 1.5,
    marginBottomMm: 1,
    marginLeftMm: 1.5,
  };
  const template = await prisma.designTemplate.create({
    data: { tenantId: tenant.id, slug: "minimal-coordinates", name: "Minimal", status: "ACTIVE", canvasDefinition: {} },
  });
  const base = {
    tenantId: tenant.id,
    connectionId: connection.id,
    shopDomain,
    productId: product.id,
    productVariantId: variant.id,
    templateId: template.id,
    area,
  };
  const conn = { id: connection.id, tenantId: tenant.id, shopDomain };

  // Fee settings repository: stored per tenant, returned only for its own connection.
  assert.equal(await getPersonalizationFee(tenant.id, connection.id), null);
  await setPersonalizationFee({
    tenantId: tenant.id,
    actorUserId: user.id,
    connectionId: connection.id,
    config: {
      schemaVersion: 1,
      connectionId: connection.id,
      externalProductId: "gid://shopify/Product/990000",
      externalVariantId: FEE_VARIANT,
      productTitle: "Engraving",
      variantTitle: "Default Title",
      priceAmount: "9.00",
      currency: "USD",
    },
  });
  assert.equal((await getPersonalizationFee(tenant.id, connection.id))?.externalVariantId, FEE_VARIANT);
  assert.equal(await getPersonalizationFee(tenant.id, crypto.randomUUID()), null, "fee is bound to its connection");
  await setPersonalizationFee({ tenantId: tenant.id, actorUserId: user.id, connectionId: connection.id, config: null });
  assert.equal(await getPersonalizationFee(tenant.id, connection.id), null, "clearing disables the fee");
  assert.equal(
    await prisma.auditLog.count({ where: { tenantId: tenant.id, action: { startsWith: "SHOPIFY_PERSONALIZATION_FEE_" } } }),
    2,
  );

  // 1. Fee paid in full: production, no issue.
  const paidRef = await approvedDesign({ ...base, fee: true, suffix: `${runId}paid` });
  const paid = await processShopifyPaidOrder({
    connection: conn,
    webhookEventId: `fee-${runId}-paid`,
    order: order("1", [{ ref: paidRef, variant: EXTERNAL_VARIANT, quantity: 2 }, { variant: FEE_VARIANT, quantity: 2 }]),
  });
  assert.equal(paid.createdJobCount, 1);
  assert.equal(paid.openIssueCount, 0);
  assert.equal(paid.disposition, "production_created");

  // 2. Fee stripped: production continues and the line is flagged, once.
  const strippedRef = await approvedDesign({ ...base, fee: true, suffix: `${runId}strip` });
  const strippedOrder = order("2", [{ ref: strippedRef, variant: EXTERNAL_VARIANT, quantity: 1 }]);
  const stripped = await processShopifyPaidOrder({ connection: conn, webhookEventId: `fee-${runId}-strip`, order: strippedOrder });
  assert.equal(stripped.createdJobCount, 1, "a missing fee does not block production");
  assert.equal(stripped.openIssueCount, 1);
  const issue = await prisma.storefrontOrderIssue.findFirstOrThrow({ where: { orderId: stripped.orderId } });
  assert.equal(issue.code, "PERSONALIZATION_FEE_MISSING");
  assert.equal(issue.designReference, strippedRef);
  const strippedOrderRow = await prisma.order.findUniqueOrThrow({ where: { id: stripped.orderId } });
  assert.notEqual(strippedOrderRow.status, "AWAITING_APPROVAL", "an order with production is not held for approval");
  const replay = await processShopifyPaidOrder({ connection: conn, webhookEventId: `fee-${runId}-strip-2`, order: strippedOrder });
  assert.equal(replay.createdJobCount, 0);
  assert.equal(replay.openIssueCount, 1, "replay must not duplicate the fee issue");

  // 3. Fee short: two designs share three fee units for four items; one line is flagged.
  const shortA = await approvedDesign({ ...base, fee: true, suffix: `${runId}shA` });
  const shortB = await approvedDesign({ ...base, fee: true, suffix: `${runId}shB` });
  const short = await processShopifyPaidOrder({
    connection: conn,
    webhookEventId: `fee-${runId}-short`,
    order: order("3", [
      { ref: shortA, variant: EXTERNAL_VARIANT, quantity: 2 },
      { ref: shortB, variant: EXTERNAL_VARIANT, quantity: 2 },
      { variant: FEE_VARIANT, quantity: 3 },
    ]),
  });
  assert.equal(short.createdJobCount, 2);
  assert.equal(short.openIssueCount, 1);

  // 4. Approved before any fee was configured: never flagged.
  const legacyRef = await approvedDesign({ ...base, fee: false, suffix: `${runId}legacy` });
  const legacy = await processShopifyPaidOrder({
    connection: conn,
    webhookEventId: `fee-${runId}-legacy`,
    order: order("4", [{ ref: legacyRef, variant: EXTERNAL_VARIANT, quantity: 1 }]),
  });
  assert.equal(legacy.createdJobCount, 1);
  assert.equal(legacy.openIssueCount, 0);

  // 5. Proof lookups: buyer by shop + reference, admin by tenant + shop + order.
  const unknownRef = `csd_${"z".repeat(43)}`;
  const buyer = await findBuyerDesignProofs({ shopDomain, references: [paidRef, strippedRef, unknownRef, paidRef] });
  assert.deepEqual(buyer.map((proof) => proof.reference).sort(), [paidRef, strippedRef].sort());
  assert.equal(buyer[0].productName, "Bar necklace");
  assert.deepEqual(
    await findBuyerDesignProofs({ shopDomain: `other-${runId}.myshopify.com`, references: [paidRef] }),
    [],
    "another shop's token never resolves these references",
  );
  const loaded = await loadDesignProofSnapshot(paidRef);
  assert.ok(loaded, "approved reference loads its immutable snapshot");
  assert.match(generateCustomerProofSvg(loaded.snapshot, "Proof"), /<path/);
  assert.equal(await loadDesignProofSnapshot(unknownRef), null);

  const adminOrder = await findAdminOrderDesignProofs({
    tenantId: tenant.id,
    shopDomain,
    externalOrderId: strippedOrder.externalOrderId,
  });
  assert.ok(adminOrder);
  assert.equal(adminOrder.items.length, 1);
  assert.equal(adminOrder.items[0].designReference, strippedRef);
  assert.ok(adminOrder.items[0].productionJob, "the job status is returned");
  assert.deepEqual(adminOrder.storefrontIssues.map((issue) => issue.code), ["PERSONALIZATION_FEE_MISSING"]);
  assert.equal(
    await findAdminOrderDesignProofs({ tenantId: crypto.randomUUID(), shopDomain, externalOrderId: strippedOrder.externalOrderId }),
    null,
    "another tenant cannot read the order",
  );
  assert.equal(
    await findAdminOrderDesignProofs({ tenantId: tenant.id, shopDomain: `other-${runId}.myshopify.com`, externalOrderId: strippedOrder.externalOrderId }),
    null,
    "the shop must match the tenant's connection",
  );

  // A disconnected store stops serving proofs.
  await prisma.storefrontConnection.update({ where: { id: connection.id }, data: { status: "DISCONNECTED", disconnectedAt: new Date() } });
  assert.equal(await loadDesignProofSnapshot(paidRef), null);
  assert.deepEqual(await findBuyerDesignProofs({ shopDomain, references: [paidRef] }), []);

  console.log(JSON.stringify({ passed: true, cases: 5, runId }));
} finally {
  if (tenantId) {
    const id = tenantId;
    await prisma.$transaction([
      prisma.productionJob.deleteMany({ where: { tenantId: id } }),
      prisma.storefrontOrderIssue.deleteMany({ where: { tenantId: id } }),
      prisma.order.deleteMany({ where: { tenantId: id } }),
      prisma.storefrontDesignSession.deleteMany({ where: { tenantId: id } }),
      prisma.designProject.deleteMany({ where: { tenantId: id } }),
      prisma.designTemplate.deleteMany({ where: { tenantId: id } }),
      prisma.product.deleteMany({ where: { tenantId: id } }),
      prisma.auditLog.deleteMany({ where: { tenantId: id } }),
      prisma.storefrontConnection.deleteMany({ where: { tenantId: id } }),
      prisma.tenant.delete({ where: { id } }),
      prisma.user.deleteMany({ where: { email: `fee-smoke-${runId}@example.test` } }),
    ]);
  }
  await prisma.$disconnect();
}
