import { shopifyPlanEntitlements } from "@/lib/domain/billing/shopify-app-pricing";

export const SHOPIFY_APP_STORE_URL = "https://apps.shopify.com/coordinate-studio";
export const merchantPlans = (["starter", "studio", "scale"] as const).map((key) => shopifyPlanEntitlements[key]);
export function formatUsdMinor(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: amount % 100 ? 2 : 0 }).format(amount / 100);
}
