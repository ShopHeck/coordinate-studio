import "server-only";

import { Prisma } from "@prisma/client";

import { withPrisma } from "@/lib/db/client";

export type RateLimitBucket = {
  requestCount: number;
  windowStart: Date;
  expiresAt: Date;
};

export async function consumeRateLimitBucket(input: {
  scope: string;
  subjectHash: string;
  windowStart: Date;
  expiresAt: Date;
}): Promise<RateLimitBucket> {
  const rows = await withPrisma((prisma) => prisma.$queryRaw<RateLimitBucket[]>(Prisma.sql`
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
    VALUES (
      gen_random_uuid(),
      ${input.scope},
      ${input.subjectHash},
      ${input.windowStart},
      1,
      ${input.expiresAt},
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    )
    ON CONFLICT ("scope", "subjectHash")
    DO UPDATE SET
      "windowStart" = EXCLUDED."windowStart",
      "requestCount" = CASE
        WHEN "RequestRateLimitBucket"."windowStart" = EXCLUDED."windowStart"
          THEN "RequestRateLimitBucket"."requestCount" + 1
        ELSE 1
      END,
      "expiresAt" = EXCLUDED."expiresAt",
      "updatedAt" = CURRENT_TIMESTAMP
    RETURNING
      "requestCount",
      "windowStart",
      "expiresAt"
  `));
  const bucket = rows[0];
  if (!bucket) throw new Error("RATE_LIMIT_BUCKET_WRITE_FAILED");
  return bucket;
}

export async function deleteExpiredRateLimitBuckets(now = new Date()) {
  return withPrisma(async (prisma) => {
    const result = await prisma.requestRateLimitBucket.deleteMany({
      where: { expiresAt: { lt: now } },
    });
    return result.count;
  });
}
