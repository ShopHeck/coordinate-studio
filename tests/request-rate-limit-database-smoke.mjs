import assert from "node:assert/strict";

import pg from "pg";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("DATABASE_URL_REQUIRED");

const pool = new pg.Pool({ connectionString, max: 1 });
const client = await pool.connect();
const scope = `acceptance-${Date.now()}`;
const subjectHash = "c".repeat(64);
const windowStart = new Date(Math.floor(Date.now() / 60_000) * 60_000);
const expiresAt = new Date(windowStart.getTime() + 60_000);
const consume = `
  INSERT INTO "RequestRateLimitBucket" (
    "id",
    "scope",
    "subjectHash",
    "windowStart",
    "requestCount",
    "expiresAt",
    "createdAt",
    "updatedAt"
  )
  VALUES (gen_random_uuid(), $1, $2, $3, 1, $4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  ON CONFLICT ("scope", "subjectHash")
  DO UPDATE SET
    "requestCount" = "RequestRateLimitBucket"."requestCount" + 1,
    "updatedAt" = CURRENT_TIMESTAMP
  RETURNING "requestCount"
`;

try {
  const security = await client.query(`
    SELECT
      c.relrowsecurity AS "rlsEnabled",
      CASE
        WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
          THEN has_table_privilege('anon', '"RequestRateLimitBucket"', 'SELECT')
        ELSE false
      END AS "anonCanSelect",
      CASE
        WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
          THEN has_table_privilege('authenticated', '"RequestRateLimitBucket"', 'SELECT')
        ELSE false
      END AS "authenticatedCanSelect"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'RequestRateLimitBucket'
  `);
  assert.equal(security.rows[0]?.rlsEnabled, true);
  assert.equal(security.rows[0]?.anonCanSelect, false);
  assert.equal(security.rows[0]?.authenticatedCanSelect, false);

  await client.query("BEGIN");
  const first = await client.query(consume, [scope, subjectHash, windowStart, expiresAt]);
  const second = await client.query(consume, [scope, subjectHash, windowStart, expiresAt]);
  assert.equal(first.rows[0]?.requestCount, 1);
  assert.equal(second.rows[0]?.requestCount, 2);
  await client.query("ROLLBACK");

  console.log("Request limiter atomic increment, RLS, and direct-role revocation passed.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  throw error;
} finally {
  client.release();
  await pool.end();
}
