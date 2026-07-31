import { describe, expect, it } from "vitest";

import { prismaPgConfig } from "@/lib/db/connection";
import { SUPABASE_ROOT_CA } from "@/lib/db/supabase-ca";

describe("Prisma PostgreSQL connection security", () => {
  it("pins the Supabase CA and removes conflicting URL SSL settings", () => {
    const config = prismaPgConfig(
      "postgresql://postgres.project:password@aws-0-us-east-2.pooler.supabase.com:5432/postgres?sslmode=require",
    );

    expect(config.connectionString).not.toContain("sslmode");
    expect(config.ssl).toEqual({ ca: SUPABASE_ROOT_CA, rejectUnauthorized: true });
  });

  it("leaves non-Supabase database configuration unchanged", () => {
    const connectionString = "postgresql://postgres:password@localhost:5432/coordinate_studio";
    expect(prismaPgConfig(connectionString)).toEqual({ connectionString });
  });
});
