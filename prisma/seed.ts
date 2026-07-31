import { PrismaPg } from "@prisma/adapter-pg";
import { MembershipRole, MembershipStatus, PrismaClient, ProductStatus } from "@prisma/client";
import { config } from "dotenv";

import { prismaPgConfig } from "../lib/db/connection";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required to seed Coordinate Studio.");

const prisma = new PrismaClient({ adapter: new PrismaPg(prismaPgConfig(connectionString)) });

const templates = [
  { slug: "minimal-coordinates", name: "Minimal Coordinates", description: "Coordinates centered with maximum breathing room.", slots: ["coordinates"] },
  { slug: "coordinates-with-date", name: "Coordinates with Date", description: "A date paired with the selected coordinates.", slots: ["dateText", "coordinates"] },
  { slug: "coordinates-with-names", name: "Coordinates with Names", description: "Names or initials above the coordinates.", slots: ["primaryText", "coordinates"] },
  { slug: "compass-location", name: "Compass Location", description: "A restrained compass mark beside the coordinates.", slots: ["compass", "coordinates"] },
  { slug: "heart-location", name: "Heart Location", description: "A heart marker paired with the meaningful place.", slots: ["heart", "placeLabel", "coordinates"] },
  { slug: "location-and-short-message", name: "Location and Short Message", description: "A place name with a short personal message.", slots: ["placeLabel", "message", "coordinates"] },
];

async function main() {
  const tenant = await prisma.tenant.upsert({
    where: { slug: "coordinate-studio-demo" },
    update: {},
    create: {
      slug: "coordinate-studio-demo",
      name: "Coordinate Studio Demo",
      status: "ACTIVE",
      brandSettings: { accent: "#ad8a4e", background: "#f5f1ea" },
    },
  });

  const material = await prisma.material.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: "SS-MATTE-BLACK" } },
    update: {},
    create: {
      tenantId: tenant.id,
      code: "SS-MATTE-BLACK",
      name: "Matte black stainless steel",
    },
  });

  const product = await prisma.product.upsert({
    where: { tenantId_slug: { tenantId: tenant.id, slug: "bar-pendant" } },
    update: {},
    create: {
      tenantId: tenant.id,
      slug: "bar-pendant",
      name: "Bar Pendant",
      sku: "BAR-PENDANT",
      description: "A slim stainless-steel pendant for location-inspired engravings.",
      status: ProductStatus.ACTIVE,
      basePriceCents: 6400,
      estimatedSetupSec: 180,
      estimatedEngravingSec: 240,
    },
  });

  const variant = await prisma.productVariant.upsert({
    where: { productId_sku: { productId: product.id, sku: "BAR-PENDANT-BLK" } },
    update: {},
    create: {
      productId: product.id,
      materialId: material.id,
      sku: "BAR-PENDANT-BLK",
      name: "Matte Black",
      color: "Matte Black",
      priceCents: 6400,
    },
  });

  const engravingArea = await prisma.engravingArea.findFirst({
    where: { productId: product.id, productVariantId: variant.id, name: "Front" },
  });
  if (!engravingArea) {
    await prisma.engravingArea.create({
      data: {
        productId: product.id,
        productVariantId: variant.id,
        name: "Front",
        widthMm: 38,
        heightMm: 8,
        marginTopMm: 0.7,
        marginRightMm: 0.9,
        marginBottomMm: 0.7,
        marginLeftMm: 0.9,
      },
    });
  }

  for (const [index, templateDefinition] of templates.entries()) {
    const canvasDefinition = {
      schemaVersion: 2,
      widthMm: 38,
      heightMm: 8,
      layoutKey: templateDefinition.slug,
      slots: templateDefinition.slots,
    };
    const template = await prisma.designTemplate.upsert({
      where: { tenantId_slug_version: { tenantId: tenant.id, slug: templateDefinition.slug, version: 1 } },
      update: {
        name: templateDefinition.name,
        description: templateDefinition.description,
        status: ProductStatus.ACTIVE,
        canvasDefinition,
      },
      create: {
        tenantId: tenant.id,
        slug: templateDefinition.slug,
        name: templateDefinition.name,
        description: templateDefinition.description,
        version: 1,
        status: ProductStatus.ACTIVE,
        canvasDefinition,
      },
    });
    await prisma.templateProduct.upsert({
      where: { templateId_productId: { templateId: template.id, productId: product.id } },
      update: { sortOrder: index },
      create: { templateId: template.id, productId: product.id, sortOrder: index },
    });
  }

  const machine = await prisma.machineProfile.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "Portable UV Laser" } },
    update: {
      manufacturer: "Coordinate Studio",
      model: "UV production profile",
      exportCapabilities: { formats: ["SVG"], directMachineControl: false },
      isActive: true,
    },
    create: {
      tenantId: tenant.id,
      name: "Portable UV Laser",
      manufacturer: "Coordinate Studio",
      model: "UV production profile",
      exportCapabilities: { formats: ["SVG"], directMachineControl: false },
    },
  });

  await prisma.materialPreset.upsert({
    where: {
      machineProfileId_materialId_name: {
        machineProfileId: machine.id,
        materialId: material.id,
        name: "Matte black stainless · review required",
      },
    },
    update: {
      settings: { mode: "operator-reviewed", passes: 1, directMachineControl: false },
      isDefault: true,
    },
    create: {
      tenantId: tenant.id,
      machineProfileId: machine.id,
      materialId: material.id,
      name: "Matte black stainless · review required",
      settings: { mode: "operator-reviewed", passes: 1, directMachineControl: false },
      isDefault: true,
    },
  });

  const staffUserId = process.env.SEED_STAFF_USER_ID;
  const staffEmail = process.env.SEED_STAFF_EMAIL;
  if ((staffUserId && !staffEmail) || (!staffUserId && staffEmail)) {
    throw new Error("SEED_STAFF_USER_ID and SEED_STAFF_EMAIL must be provided together.");
  }
  if (staffUserId && staffEmail) {
    const staffRole = MembershipRole[process.env.SEED_STAFF_ROLE as keyof typeof MembershipRole]
      ?? MembershipRole.BUSINESS_OWNER;
    await prisma.user.upsert({
      where: { id: staffUserId },
      update: { email: staffEmail, deletedAt: null },
      create: { id: staffUserId, email: staffEmail },
    });
    await prisma.tenantMembership.upsert({
      where: { tenantId_userId: { tenantId: tenant.id, userId: staffUserId } },
      update: { role: staffRole, status: MembershipStatus.ACTIVE, joinedAt: new Date() },
      create: {
        tenantId: tenant.id,
        userId: staffUserId,
        role: staffRole,
        status: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exitCode = 1;
  });
