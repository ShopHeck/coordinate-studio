import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the worker database smoke test.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

try {
  const [migration] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS "count"
    FROM "_prisma_migrations"
    WHERE migration_name IN (
      '20260729182246_durable_privacy_workers',
      '20260729183530_retained_order_boundary'
    )
      AND finished_at IS NOT NULL
      AND rolled_back_at IS NULL
  `;
  const tables = await prisma.$queryRaw`
    SELECT
      c.relname AS "tableName",
      c.relrowsecurity AS "rlsEnabled",
      has_table_privilege('anon', format('public.%I', c.relname), 'SELECT,INSERT,UPDATE,DELETE')
        AS "anonHasDataPrivilege",
      has_table_privilege('authenticated', format('public.%I', c.relname), 'SELECT,INSERT,UPDATE,DELETE')
        AS "authenticatedHasDataPrivilege"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN (
        'DurableJob',
        'PrivacyArtifact',
        'RetainedOrderItemSummary',
        'PrivacyRetentionMetric'
      )
    ORDER BY c.relname
  `;
  const [bucket] = await prisma.$queryRaw`
    SELECT public, file_size_limit AS "fileSizeLimit", allowed_mime_types AS "allowedMimeTypes"
    FROM storage.buckets
    WHERE id = 'privacy-exports'
  `;
  const fixtureCount = await prisma.tenant.count({
    where: { slug: { startsWith: "privacy-worker-" } },
  });
  const checks = {
    workerMigrationsApplied: migration?.count === 2,
    allWorkerTablesPresent: tables.length === 4,
    allWorkerTablesRlsEnabled: tables.every((table) => table.rlsEnabled === true),
    browserRolesRevoked: tables.every((table) => (
      table.anonHasDataPrivilege === false
      && table.authenticatedHasDataPrivilege === false
    )),
    privateArtifactBucketConfigured:
      bucket?.public === false
      && Number(bucket?.fileSizeLimit) === 10 * 1024 * 1024
      && bucket?.allowedMimeTypes?.includes("application/json"),
    noWorkerFixturesRemain: fixtureCount === 0,
  };
  console.log(JSON.stringify(checks));
  if (Object.values(checks).some((passed) => !passed)) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
