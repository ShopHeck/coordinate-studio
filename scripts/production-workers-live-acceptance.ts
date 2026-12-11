import { z } from "zod";

import { getServerEnv } from "@/lib/config/env";

const env = getServerEnv();
if (env.APP_ENV !== "production") {
  throw new Error("PRODUCTION_WORKER_ACCEPTANCE_REQUIRES_PRODUCTION_ENV");
}
if (env.NEXT_PUBLIC_APP_URL !== "https://studio.ourcoordinates.com") {
  throw new Error("PRODUCTION_WORKER_ACCEPTANCE_REQUIRES_PRODUCTION_ORIGIN");
}
if (!env.CRON_SECRET) throw new Error("PRODUCTION_WORKER_ACCEPTANCE_REQUIRES_CRON_SECRET");

const origin = new URL(env.NEXT_PUBLIC_APP_URL).origin;
const responseSchema = z.object({ data: z.record(z.string(), z.unknown()) });

async function invoke(path: string) {
  const response = await fetch(new URL(path, origin), {
    headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    cache: "no-store",
    signal: AbortSignal.timeout(55_000),
  });
  if (!response.ok) throw new Error(`PRODUCTION_WORKER_FAILED_${response.status}`);
  return responseSchema.parse(await response.json()).data;
}

const [privacy, billing] = await Promise.all([
  invoke("/api/internal/workers/privacy"),
  invoke("/api/internal/workers/shopify-billing"),
]);

console.log(JSON.stringify({
  origin,
  privacy,
  billing,
  secretsPrinted: false,
}, null, 2));
