import assert from "node:assert/strict";

import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL_REQUIRED");

const client = new pg.Client({ connectionString });
await client.connect();

try {
  await client.query("BEGIN");
  const tables = ["ShopifyAppSubscription", "ShopifyUsageEvent"];
  for (const table of tables) {
    const security = await client.query(
      `SELECT c.relrowsecurity
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = $1`,
      [table],
    );
    assert.equal(security.rows[0]?.relrowsecurity, true, `${table} must have RLS enabled`);
    for (const role of ["anon", "authenticated"]) {
      const exists = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role]);
      if (exists.rowCount) {
        const privilege = await client.query(
          "SELECT has_table_privilege($1::text, format('public.%I', $2::text), 'SELECT,INSERT,UPDATE,DELETE') AS granted",
          [role, table],
        );
        assert.equal(privilege.rows[0]?.granted, false, `${role} must not access ${table}`);
      }
    }
  }

  const tenantId = crypto.randomUUID();
  const connectionId = crypto.randomUUID();
  await client.query(
    `INSERT INTO "Tenant" ("id", "slug", "name", "createdAt", "updatedAt")
     VALUES ($1, $2, 'Billing smoke tenant', now(), now())`,
    [tenantId, `billing-smoke-${tenantId.slice(0, 8)}`],
  );
  await client.query(
    `INSERT INTO "StorefrontConnection" (
       "id", "tenantId", "provider", "shopDomain", "externalShopId", "status",
       "accessTokenCiphertext", "scopes", "apiVersion", "syncPolicy",
       "createdAt", "updatedAt"
     ) VALUES (
       $1, $2, 'SHOPIFY', $3, $4, 'ACTIVE',
       'not-a-real-credential', ARRAY['read_products'], '2026-07', '{}'::jsonb,
       now(), now()
     )`,
    [
      connectionId,
      tenantId,
      `billing-smoke-${tenantId.slice(0, 8)}.myshopify.com`,
      `gid://shopify/Shop/${Date.now()}`,
    ],
  );
  await client.query(
    `INSERT INTO "ShopifyAppSubscription" (
       "tenantId", "storefrontConnectionId", "externalAppId", "externalShopId",
       "status", "planHandle", "billingPeriod", "planItems",
       "lastVerifiedAt", "createdAt", "updatedAt"
     ) VALUES (
       $1, $2, 'gid://shopify/App/403999752193', $3,
       'ACTIVE', 'studio', 'EVERY_30_DAYS', '[{"handle":"studio"}]'::jsonb,
       now(), now(), now()
     )`,
    [tenantId, connectionId, `gid://shopify/Shop/${Date.now()}`],
  );
  const persisted = await client.query(
    `SELECT "status", "planHandle"
       FROM "ShopifyAppSubscription"
      WHERE "tenantId" = $1 AND "storefrontConnectionId" = $2`,
    [tenantId, connectionId],
  );
  assert.equal(persisted.rows[0]?.status, "ACTIVE");
  assert.equal(persisted.rows[0]?.planHandle, "studio");
  await client.query("ROLLBACK");
  console.log("Shopify billing schema, RLS, revocation, and subscription constraints passed.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
