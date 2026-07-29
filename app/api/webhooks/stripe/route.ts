import { getServerEnv } from "@/lib/config/env";
import { reduceStripeWebhook } from "@/lib/db/stripe-webhook-repository";
import { normalizeStripeWebhook, verifyStripeEvent } from "@/lib/integrations/payments/stripe";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: { code: "MISSING_SIGNATURE" } }, { status: 400, headers });
  if (!getServerEnv().STRIPE_SECRET_KEY || !getServerEnv().STRIPE_WEBHOOK_SECRET) {
    return Response.json({ error: { code: "STRIPE_NOT_CONFIGURED" } }, { status: 503, headers });
  }

  let message;
  try {
    message = normalizeStripeWebhook(await verifyStripeEvent(await request.text(), signature));
  } catch {
    return Response.json({ error: { code: "INVALID_SIGNATURE" } }, { status: 400, headers });
  }

  try {
    const result = await reduceStripeWebhook(message);
    return Response.json({ data: result }, { headers });
  } catch (error) {
    console.error("stripe_webhook.processing_failed", {
      eventId: message.externalId,
      eventType: message.eventType,
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ error: { code: "WEBHOOK_PROCESSING_FAILED" } }, { status: 503, headers });
  }
}
