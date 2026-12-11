import "server-only";

import { getServerEnv } from "@/lib/config/env";
import {
  operationsAlertInputSchema,
  operationsAlertReceiptSchema,
  type OperationsAlertInput,
} from "@/lib/domain/operations/operations-alert";

export async function sendOperationsAlert(input: OperationsAlertInput) {
  const env = getServerEnv();
  if (!env.OPERATIONS_ALERT_WEBHOOK_URL || !env.OPERATIONS_ALERT_WEBHOOK_TOKEN) {
    return { configured: false, delivered: false, receiptId: null };
  }
  const alert = operationsAlertInputSchema.parse(input);
  let response: Response;
  try {
    response = await fetch(env.OPERATIONS_ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.OPERATIONS_ALERT_WEBHOOK_TOKEN}`,
        "content-type": "application/json",
      },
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
    return { configured: true, delivered: false, receiptId: null };
  }
  if (!response.ok) return { configured: true, delivered: false, receiptId: null };
  const receipt = operationsAlertReceiptSchema.safeParse(await response.json().catch(() => null));
  return {
    configured: true,
    delivered: receipt.success,
    receiptId: receipt.success ? receipt.data.receipt_id : null,
  };
}
