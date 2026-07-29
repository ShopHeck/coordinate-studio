import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the Shopify Sprint 7 database smoke test.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

try {
  const [table] = await prisma.$queryRaw`
    SELECT
      c.relrowsecurity AS "rlsEnabled",
      has_table_privilege('anon', 'public."StorefrontMerchantIdentity"', 'SELECT')
        OR has_table_privilege('anon', 'public."StorefrontMerchantIdentity"', 'INSERT')
        OR has_table_privilege('anon', 'public."StorefrontMerchantIdentity"', 'UPDATE')
        OR has_table_privilege('anon', 'public."StorefrontMerchantIdentity"', 'DELETE') AS "anonHasDataPrivilege",
      has_table_privilege('authenticated', 'public."StorefrontMerchantIdentity"', 'SELECT')
        OR has_table_privilege('authenticated', 'public."StorefrontMerchantIdentity"', 'INSERT')
        OR has_table_privilege('authenticated', 'public."StorefrontMerchantIdentity"', 'UPDATE')
        OR has_table_privilege('authenticated', 'public."StorefrontMerchantIdentity"', 'DELETE') AS "authenticatedHasDataPrivilege"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'StorefrontMerchantIdentity'
  `;
  const [email] = await prisma.$queryRaw`
    SELECT is_nullable = 'YES' AS "emailIsNullable"
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'email'
  `;

  const checks = {
    merchantIdentityTableExists: Boolean(table),
    merchantIdentityRlsEnabled: table?.rlsEnabled === true,
    anonDataPrivilegesRevoked: table?.anonHasDataPrivilege === false,
    authenticatedDataPrivilegesRevoked: table?.authenticatedHasDataPrivilege === false,
    userEmailOptional: email?.emailIsNullable === true,
  };
  console.log(JSON.stringify(checks));
  if (Object.values(checks).some((passed) => !passed)) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
