import { getServerEnv } from "@/lib/config/env";
import { voidShopifyUsageEventsForShop } from "@/lib/db/shopify-billing-repository";

const env = getServerEnv();
if (env.APP_ENV !== "staging") throw new Error("SHOPIFY_USAGE_RESOLUTION_REQUIRES_STAGING_ENV");
if (!env.NEXT_PUBLIC_APP_URL?.includes("staging")) {
  throw new Error("SHOPIFY_USAGE_RESOLUTION_REQUIRES_STAGING_ORIGIN");
}
if (!process.argv.includes("--apply")) throw new Error("SHOPIFY_USAGE_RESOLUTION_REQUIRES_APPLY");

const shopArgument = process.argv.find((argument) => argument.startsWith("--shop="));
const shopDomain = shopArgument?.slice("--shop=".length).toLowerCase();
if (!shopDomain || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shopDomain)) {
  throw new Error("SHOPIFY_USAGE_RESOLUTION_SHOP_INVALID");
}

const result = await voidShopifyUsageEventsForShop({
  shopDomain,
  meterHandle: env.SHOPIFY_EXPORT_METER_HANDLE,
  reason: "NON_BILLABLE_APP_AUTHORITY",
});

console.log(JSON.stringify({
  ...result,
  environment: "staging",
  shopDomain,
  secretsPrinted: false,
}, null, 2));
