import { getServerEnv } from "@/lib/config/env";
import { sendOperationsAlert } from "@/lib/integrations/operations/alert-webhook";

const env = getServerEnv();
if (env.APP_ENV !== "staging") throw new Error("OPERATIONS_ALERT_ACCEPTANCE_REQUIRES_STAGING_ENV");
if (!env.NEXT_PUBLIC_APP_URL || !env.NEXT_PUBLIC_APP_URL.includes("staging")) {
  throw new Error("OPERATIONS_ALERT_ACCEPTANCE_REQUIRES_STAGING_ORIGIN");
}

const result = await sendOperationsAlert({
  severity: "warning",
  code: "STAGING_SUBMISSION_ALERT_TEST",
  metrics: { syntheticFailures: 1 },
});

console.log(JSON.stringify({
  environment: "staging",
  code: "STAGING_SUBMISSION_ALERT_TEST",
  configured: result.configured,
  delivered: result.delivered,
  receiptId: result.receiptId,
}));

if (!result.configured) throw new Error("OPERATIONS_ALERT_DESTINATION_NOT_CONFIGURED");
if (!result.delivered) throw new Error("OPERATIONS_ALERT_DELIVERY_FAILED");
