import { describe, expect, it } from "vitest";
import { migrationUrlProblem, shouldMigrate } from "./vercel-build.mjs";

describe("vercel-build", () => {
  it("migrates only production unless a preview opts in", () => {
    expect(shouldMigrate({ VERCEL_ENV: "production" })).toBe(true);
    expect(shouldMigrate({ VERCEL_ENV: "preview" })).toBe(false);
    expect(shouldMigrate({})).toBe(false);
    expect(shouldMigrate({ VERCEL_ENV: "preview", MIGRATE_ON_BUILD: "1" })).toBe(true);
    expect(shouldMigrate({ VERCEL_ENV: "production", MIGRATE_ON_BUILD: "0" })).toBe(false);
  });

  it("rejects missing, malformed, and transaction-pooler migration URLs", () => {
    expect(migrationUrlProblem({})).toMatch(/not set/);
    expect(migrationUrlProblem({ DIRECT_URL: "[SENSITIVE]" })).toMatch(/not a valid/);
    expect(migrationUrlProblem({ DIRECT_URL: "mysql://u:p@h:3306/db" })).toMatch(/not a postgresql/);
    expect(migrationUrlProblem({ DIRECT_URL: "postgresql://u:p@h.pooler.supabase.com:6543/postgres" })).toMatch(/6543/);
    expect(migrationUrlProblem({ DIRECT_URL: "postgresql://u:p@h.pooler.supabase.com:5432/postgres" })).toBeNull();
    expect(migrationUrlProblem({ DATABASE_URL: "postgres://u:p@h:5432/postgres" })).toBeNull();
  });
});
