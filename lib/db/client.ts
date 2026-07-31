import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

import { requireEnv } from "@/lib/config/env";
import { prismaPgConfig } from "@/lib/db/connection";
import { databaseReadRetryDelayMs, isRetryableDatabaseReadError } from "@/lib/db/read-retry";

function createPrismaClient() {
  const adapter = new PrismaPg(prismaPgConfig(requireEnv("DATABASE_URL")));
  return new PrismaClient({ adapter });
}

/**
 * Cloudflare request contexts cannot safely reuse TCP I/O that was opened by a
 * previous request. Keep the Prisma client scoped to one repository operation
 * and release its pool when the operation completes.
 */
export async function withPrisma<T>(operation: (prisma: PrismaClient) => Promise<T>) {
  const prisma = createPrismaClient();
  try {
    return await operation(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Shared hosted poolers can briefly reject a fresh connection. Retrying is
 * limited to explicitly read-only repository operations because a lost write
 * response is ambiguous and must be resolved through domain idempotency.
 */
export async function withPrismaRead<T>(operation: (prisma: PrismaClient) => Promise<T>) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await withPrisma(operation);
    } catch (error) {
      if (attempt === maxAttempts || !isRetryableDatabaseReadError(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, databaseReadRetryDelayMs(attempt)));
    }
  }
  throw new Error("DATABASE_READ_RETRY_EXHAUSTED");
}
