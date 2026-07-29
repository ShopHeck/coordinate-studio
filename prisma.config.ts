import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Match the application's local environment convention while preserving any
// explicit shell/CI values as the highest-priority source.
config({ path: ".env.local", quiet: true });
config({ quiet: true });

const validationOnlyUrl = "postgresql://invalid:invalid@127.0.0.1:5432/coordinate_studio";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Validation and client generation do not contact PostgreSQL. Commands
    // that do connect will fail clearly unless DATABASE_URL is configured.
    // Migrations prefer a direct connection; application queries use the
    // pooled DATABASE_URL through the Prisma adapter in lib/db/client.ts.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? validationOnlyUrl,
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
