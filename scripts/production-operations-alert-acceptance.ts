import { getServerEnv } from "@/lib/config/env";
import { sendOperationsAlert } from "@/lib/integrations/operations/alert-webhook";

const env = getServerEnv();
if (env.APP_ENV !== "production") {
  throw new Error("OPERATIONS_ALERT_ACCEPTANCE_REQUIRES_PRODUCTION_ENV");
}
if (env.NEXT_PUBLIC_APP_URL !== "https://studio.ourcoordinates.com") {
  throw new Error("OPERATIONS_ALERT_ACCEPTANCE_REQUIRES_PRODUCTION_ORIGIN");
}

const result = await sendOperationsAlert({
  severity: "warning",
  code: "PRODUCTION_SUBMISSION_ALERT_TEST",
  metrics: { syntheticFailures: 1 },
});

console.log(JSON.stringify({
  environment: "production",
  code: "PRODUCTION_SUBMISSION_ALERT_TEST",
  configured: result.configured,
  delivered: result.delivered,
  receiptId: result.receiptId,
}));

if (!result.configured) throw new Error("OPERATIONS_ALERT_DESTINATION_NOT_CONFIGURED");
if (!result.delivered) throw new Error("OPERATIONS_ALERT_DELIVERY_FAILED");
