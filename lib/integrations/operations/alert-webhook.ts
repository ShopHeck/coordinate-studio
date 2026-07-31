import "server-only";

import { z } from "zod";

import { getServerEnv } from "@/lib/config/env";

const alertSchema = z.object({
  severity: z.enum(["warning", "critical"]),
  code: z.string().regex(/^[A-Z][A-Z0-9_]{2,80}$/),
  metrics: z.record(z.string().regex(/^[a-z][A-Za-z0-9]{0,63}$/), z.number().int().nonnegative()),
});

export async function sendOperationsAlert(input: z.input<typeof alertSchema>) {
  const env = getServerEnv();
  if (!env.OPERATIONS_ALERT_WEBHOOK_URL) return { configured: false, delivered: false };
  const alert = alertSchema.parse(input);
  let response: Response;
  try {
    response = await fetch(env.OPERATIONS_ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        schema_version: 1,
        service: "coordinate-studio",
        environment: env.APP_ENV,
        occurred_at: new Date().toISOString(),
        ...alert,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return { configured: true, delivered: false };
  }
  return { configured: true, delivered: response.ok };
}
