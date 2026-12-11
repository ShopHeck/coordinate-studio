import { recoverLatestFailedShopifyPaidOrder } from "@/lib/application/shopify-paid-order-recovery";

const shopIndex = process.argv.indexOf("--shop");
const shopDomain = shopIndex >= 0 ? process.argv[shopIndex + 1] : undefined;
if (!shopDomain) throw new Error("SHOPIFY_PAID_ORDER_RECOVERY_REQUIRES_SHOP");

try {
  const result = await recoverLatestFailedShopifyPaidOrder(shopDomain);
  console.log(JSON.stringify({ shopDomain, ...result }, null, 2));
} catch (error) {
  const code = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message)
    ? error.message
    : "SHOPIFY_PAID_ORDER_RECOVERY_FAILED";
  const errorRecord = error && typeof error === "object" ? error as Record<string, unknown> : null;
  const cause = errorRecord?.cause && typeof errorRecord.cause === "object"
    ? errorRecord.cause as Record<string, unknown>
    : null;
  const safeDriverCode = typeof cause?.originalCode === "string" && /^[A-Z0-9_-]{2,40}$/.test(cause.originalCode)
    ? cause.originalCode
    : null;
  const safeDriverKind = typeof cause?.kind === "string" && /^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(cause.kind)
    ? cause.kind
    : null;
  const constraintMatch = typeof cause?.originalMessage === "string"
    ? cause.originalMessage.match(/constraint ["']([A-Za-z0-9_]{2,120})["']/i)
    : null;
  console.error(JSON.stringify({
    shopDomain,
    code,
    errorName: error instanceof Error ? error.name : "UnknownError",
    driverCode: safeDriverCode,
    driverKind: safeDriverKind,
    constraint: constraintMatch?.[1] ?? null,
    errorFields: errorRecord ? Object.keys(errorRecord).sort() : [],
    causeFields: cause ? Object.keys(cause).sort() : [],
  }));
  process.exitCode = 1;
}
