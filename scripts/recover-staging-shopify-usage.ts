import { getServerEnv } from "@/lib/config/env";
import { requeueShopifyUsageDeadLetters } from "@/lib/db/shopify-billing-repository";

const env = getServerEnv();
if (env.APP_ENV !== "staging") throw new Error("SHOPIFY_USAGE_RECOVERY_REQUIRES_STAGING_ENV");
if (!env.NEXT_PUBLIC_APP_URL?.includes("staging")) {
  throw new Error("SHOPIFY_USAGE_RECOVERY_REQUIRES_STAGING_ORIGIN");
}
if (!process.argv.includes("--apply")) throw new Error("SHOPIFY_USAGE_RECOVERY_REQUIRES_APPLY");

const result = await requeueShopifyUsageDeadLetters({
  meterHandle: env.SHOPIFY_EXPORT_METER_HANDLE,
  limit: 20,
});

console.log(JSON.stringify({
  ...result,
  environment: "staging",
  secretsPrinted: false,
}, null, 2));
