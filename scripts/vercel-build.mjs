// Vercel build entry point (Vercel runs `vercel-build` in place of `build`).
//
// Production deployments apply pending Prisma migrations before the app is
// built, so a release never ships code that expects columns the database
// does not have yet. Vercel already holds DATABASE_URL/DIRECT_URL, so no one
// has to copy database secrets to a laptop. Preview deployments never migrate
// unless MIGRATE_ON_BUILD=1 is set on that environment (e.g. a staging
// environment with its own database). A failed migration fails the build, and
// Vercel keeps serving the previous deployment.
import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

export function shouldMigrate(env) {
  if (env.MIGRATE_ON_BUILD === "0") return false;
  return env.VERCEL_ENV === "production" || env.MIGRATE_ON_BUILD === "1";
}

export function migrationUrlProblem(env) {
  const raw = env.DIRECT_URL || env.DATABASE_URL;
  if (!raw) return "DIRECT_URL (or DATABASE_URL) is not set for this Vercel environment.";
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "DIRECT_URL is not a valid postgresql:// URL.";
  }
  if (!/^postgres(ql)?:$/.test(url.protocol)) return "DIRECT_URL is not a postgresql:// URL.";
  // Supabase's transaction pooler (port 6543) cannot hold the advisory lock
  // `prisma migrate deploy` needs; migrations must use the session pooler
  // (5432) or a direct connection.
  if (url.port === "6543") return "DIRECT_URL points at the transaction pooler (port 6543); use the session pooler (5432) or a direct connection.";
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (shouldMigrate(process.env)) {
    const problem = migrationUrlProblem(process.env);
    if (problem) {
      console.error(`vercel-build: cannot apply migrations. ${problem}`);
      process.exit(1);
    }
    console.log(`vercel-build: applying pending migrations (${process.env.VERCEL_ENV || "unknown"} environment)`);
    run("npx", ["prisma", "migrate", "deploy"]);
  } else {
    console.log(`vercel-build: skipping migrations (${process.env.VERCEL_ENV || "local"} environment)`);
  }
  run("npx", ["prisma", "generate"]);
  run("npx", ["next", "build"]);
}
