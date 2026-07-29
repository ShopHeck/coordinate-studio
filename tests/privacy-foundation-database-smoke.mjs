import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the privacy database smoke test.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

try {
  const [table] = await prisma.$queryRaw`
    SELECT
      c.relrowsecurity AS "rlsEnabled",
      has_table_privilege('anon', 'public."PrivacyRequest"', 'SELECT,INSERT,UPDATE,DELETE')
        AS "anonHasDataPrivilege",
      has_table_privilege('authenticated', 'public."PrivacyRequest"', 'SELECT,INSERT,UPDATE,DELETE')
        AS "authenticatedHasDataPrivilege"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'PrivacyRequest'
  `;
  const [migration] = await prisma.$queryRaw`
    SELECT finished_at IS NOT NULL AS "applied"
    FROM "_prisma_migrations"
    WHERE migration_name = '20260729143000_compliance_privacy_foundation'
      AND rolled_back_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1
  `;
  const [columns] = await prisma.$queryRaw`
    SELECT
      COUNT(*) FILTER (WHERE column_name = 'subjectReferenceHash')::int AS "subjectHash",
      COUNT(*) FILTER (WHERE column_name = 'resourceReferenceHashes')::int AS "resourceHashes",
      COUNT(*) FILTER (WHERE column_name = 'dueAt')::int AS "dueAt",
      COUNT(*) FILTER (WHERE column_name = 'version')::int AS "version"
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'PrivacyRequest'
  `;
  const fixtureCount = await prisma.tenant.count({
    where: { slug: { startsWith: "privacy-flow-" } },
  });

  const checks = {
    migrationApplied: migration?.applied === true,
    privacyRequestTableExists: Boolean(table),
    privacyRequestRlsEnabled: table?.rlsEnabled === true,
    anonDataPrivilegesRevoked: table?.anonHasDataPrivilege === false,
    authenticatedDataPrivilegesRevoked: table?.authenticatedHasDataPrivilege === false,
    hashedReferencesAndDeadlinePresent:
      columns?.subjectHash === 1
      && columns?.resourceHashes === 1
      && columns?.dueAt === 1
      && columns?.version === 1,
    noPrivacyFlowFixturesRemain: fixtureCount === 0,
  };
  console.log(JSON.stringify(checks));
  if (Object.values(checks).some((passed) => !passed)) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
