import { runShopifyBillingWorkerBatch } from "@/lib/application/shopify-billing-worker";
import { getServerEnv } from "@/lib/config/env";
import { hasValidCronAuthorization } from "@/lib/security/cron-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};

export async function GET(request: Request) {
  if (!hasValidCronAuthorization(
    request.headers.get("authorization"),
    getServerEnv().CRON_SECRET,
  )) {
    return Response.json(
      { error: { code: "WORKER_UNAUTHORIZED" } },
      { status: 401, headers },
    );
  }
  try {
    const result = await runShopifyBillingWorkerBatch();
    return Response.json({ data: result }, { headers });
  } catch (error) {
    console.error("shopify_billing_worker.batch_failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: { code: "SHOPIFY_BILLING_WORKER_UNAVAILABLE" } },
      { status: 503, headers },
    );
  }
}
