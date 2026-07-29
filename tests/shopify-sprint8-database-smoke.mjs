import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the Shopify Sprint 8 database smoke test.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const protectedTables = [
  "EngravingArea",
  "ProductRenderProfile",
  "StorefrontMediaAsset",
];

try {
  const merchantTenants = await prisma.storefrontMerchantIdentity.findMany({
    distinct: ["tenantId"],
    select: { tenantId: true },
  });
  const starterCounts = await Promise.all(merchantTenants.map(async ({ tenantId }) => ({
    materials: await prisma.material.count({ where: { tenantId } }),
    templates: await prisma.designTemplate.count({ where: { tenantId, status: "ACTIVE", deletedAt: null } }),
  })));
  const tableSecurity = await Promise.all(protectedTables.map(async (tableName) => {
    const [row] = await prisma.$queryRawUnsafe(`
      SELECT
        c.relrowsecurity AS "rlsEnabled",
        has_table_privilege('anon', 'public."' || $1 || '"', 'SELECT,INSERT,UPDATE,DELETE') AS "anonHasDataPrivilege",
        has_table_privilege('authenticated', 'public."' || $1 || '"', 'SELECT,INSERT,UPDATE,DELETE') AS "authenticatedHasDataPrivilege"
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = $1
    `, tableName);
    return row;
  }));
  const [unsafePublication] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM "StorefrontProductLink" link
    JOIN "Product" product ON product.id = link."productId" AND product."tenantId" = link."tenantId"
    WHERE link.status = 'ACTIVE'
      AND product.status = 'ACTIVE'
      AND EXISTS (
        SELECT 1
        FROM "ProductVariant" variant
        WHERE variant."productId" = product.id
          AND variant."isActive" = true
          AND (
            variant."materialId" IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM "EngravingArea" area
              WHERE area."productVariantId" = variant.id
            )
            OR NOT EXISTS (
              SELECT 1
              FROM "ProductRenderProfile" profile
              JOIN "StorefrontMediaAsset" media
                ON media.id = profile."storefrontMediaAssetId"
                AND media.status = 'READY'
              WHERE profile."productVariantId" = variant.id
                AND profile.status = 'APPROVED'
            )
          )
      )
  `;

  const checks = {
    twoMerchantTenantsProvisioned: merchantTenants.length >= 2,
    starterMaterialsProvisioned: starterCounts.every((tenant) => tenant.materials >= 6),
    starterTemplatesProvisioned: starterCounts.every((tenant) => tenant.templates >= 6),
    calibrationTablesExist: tableSecurity.every(Boolean),
    calibrationTablesUseRls: tableSecurity.every((table) => table?.rlsEnabled === true),
    anonDataPrivilegesRevoked: tableSecurity.every((table) => table?.anonHasDataPrivilege === false),
    authenticatedDataPrivilegesRevoked: tableSecurity.every((table) => table?.authenticatedHasDataPrivilege === false),
    noUnsafeImportedPublication: unsafePublication?.count === 0,
  };
  console.log(JSON.stringify(checks));
  if (Object.values(checks).some((passed) => !passed)) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
