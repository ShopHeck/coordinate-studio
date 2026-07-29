import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the Shopify Sprint 9 database smoke test.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

try {
  const [security] = await prisma.$queryRaw`
    SELECT
      c.relrowsecurity AS "rlsEnabled",
      has_table_privilege('anon', 'public."StorefrontDesignSession"', 'SELECT,INSERT,UPDATE,DELETE') AS "anonHasDataPrivilege",
      has_table_privilege('authenticated', 'public."StorefrontDesignSession"', 'SELECT,INSERT,UPDATE,DELETE') AS "authenticatedHasDataPrivilege"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'StorefrontDesignSession'
  `;
  const [invalidBinding] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM "StorefrontDesignSession" session
    LEFT JOIN "StorefrontProductLink" product_link
      ON product_link."connectionId" = session."connectionId"
      AND product_link."productId" = session."productId"
      AND product_link."externalProductId" = session."externalProductId"
    LEFT JOIN "StorefrontVariantLink" variant_link
      ON variant_link."connectionId" = session."connectionId"
      AND variant_link."productVariantId" = session."productVariantId"
      AND variant_link."externalVariantId" = session."externalVariantId"
    WHERE product_link.id IS NULL OR variant_link.id IS NULL
  `;
  const [invalidApproval] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM "StorefrontDesignSession" session
    LEFT JOIN "DesignProject" project ON project.id = session."designProjectId"
    WHERE session.status = 'APPROVED'
      AND (
        project.id IS NULL
        OR project.status <> 'APPROVED'
        OR project."approvedSnapshot" IS NULL
        OR project."approvedSnapshot" #>> '{storefrontBinding,provider}' <> 'SHOPIFY'
        OR project."approvedSnapshot" #>> '{storefrontBinding,externalProductId}' <> session."externalProductId"
        OR project."approvedSnapshot" #>> '{storefrontBinding,externalVariantId}' <> session."externalVariantId"
      )
  `;
  const [approvalEvidence] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM "StorefrontDesignSession"
    WHERE status = 'APPROVED'
  `;
  const [invalidMapboxSnapshotV2] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM "StorefrontDesignSession" session
    JOIN "DesignProject" project ON project.id = session."designProjectId"
    WHERE session.status = 'APPROVED'
      AND project."placeProvider" = 'mapbox'
      AND COALESCE((project."approvedSnapshot" ->> 'schemaVersion')::int, 0) >= 2
      AND (
        project."approvedSnapshot" #>> '{location,placeProvider}' <> project."placeProvider"
        OR project."approvedSnapshot" #>> '{location,placeProviderId}' <> project."placeProviderId"
        OR project."approvedSnapshot" #>> '{location,placeLabel}' <> project."placeLabel"
        OR project."approvedSnapshot" #>> '{location,placeAddress}' <> project."placeAddress"
      )
  `;
  const [mapboxSnapshotV2Evidence] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM "StorefrontDesignSession" session
    JOIN "DesignProject" project ON project.id = session."designProjectId"
    WHERE session.status = 'APPROVED'
      AND project."placeProvider" = 'mapbox'
      AND COALESCE((project."approvedSnapshot" ->> 'schemaVersion')::int, 0) >= 2
  `;

  const checks = {
    designSessionTableExists: Boolean(security),
    designSessionTableUsesRls: security?.rlsEnabled === true,
    anonDataPrivilegesRevoked: security?.anonHasDataPrivilege === false,
    authenticatedDataPrivilegesRevoked: security?.authenticatedHasDataPrivilege === false,
    allSessionsAreShopProductVariantBound: invalidBinding?.count === 0,
    allApprovedSessionsHaveImmutableShopifySnapshots: invalidApproval?.count === 0,
    allMapboxSnapshotV2FieldsMatchProject: invalidMapboxSnapshotV2?.count === 0,
  };
  console.log(JSON.stringify({
    ...checks,
    approvedSessionCount: approvalEvidence?.count ?? 0,
    mapboxSnapshotV2Count: mapboxSnapshotV2Evidence?.count ?? 0,
  }));
  if (Object.values(checks).some((passed) => !passed)) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
