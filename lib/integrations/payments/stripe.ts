import "server-only";

import Stripe from "stripe";

import { getServerEnv, requireEnv } from "@/lib/config/env";
import { normalizeCurrency } from "@/lib/domain/commerce/cart";
import type { CheckoutPaymentStatus } from "@/lib/domain/commerce/payment";
import {
  PaymentGatewayError,
  type CreateCheckoutGatewayInput,
  type PaymentGateway,
} from "@/lib/integrations/payments/gateway";

let client: Stripe | undefined;

export function getStripeClient() {
  const key = requireEnv("STRIPE_SECRET_KEY");
  if (getServerEnv().STRIPE_MODE === "test" && !key.startsWith("sk_test_")) {
    throw new Error("STRIPE_TEST_KEY_REQUIRED");
  }
  client ??= new Stripe(key);
  return client;
}

function stripeError(error: unknown) {
  if (error instanceof Stripe.errors.StripeConnectionError) {
    return new PaymentGatewayError("STRIPE_CONNECTION_ERROR", true);
  }
  if (error instanceof Stripe.errors.StripeError) {
    return new PaymentGatewayError(`STRIPE_${error.type.toUpperCase()}`, false);
  }
  return new PaymentGatewayError("STRIPE_UNAVAILABLE", false);
}

export class StripePaymentGateway implements PaymentGateway {
  async createCheckoutSession(input: CreateCheckoutGatewayInput) {
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    try {
      const session = await getStripeClient().checkout.sessions.create({
        mode: "payment",
        client_reference_id: input.orderId,
        customer_email: input.customerEmail,
        line_items: input.lines.map((line) => ({
          quantity: line.quantity,
          price_data: {
            currency: normalizeCurrency(input.currency),
            unit_amount: line.unitPriceCents,
            product_data: { name: line.productName, metadata: { sku: line.sku } },
          },
        })),
        metadata: {
          commerceSource: "DIRECT",
          tenantId: input.tenantId,
          cartId: input.cartId,
          orderId: input.orderId,
          orderNumber: input.orderNumber,
          paymentId: input.paymentId,
        },
        payment_intent_data: {
          metadata: { commerceSource: "DIRECT", tenantId: input.tenantId, orderId: input.orderId, paymentId: input.paymentId },
        },
        shipping_address_collection: { allowed_countries: ["US"] },
        success_url: `${input.baseUrl}/order/${input.orderId}/confirmation?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${input.baseUrl}/checkout?cancelled=1&orderId=${input.orderId}`,
        expires_at: Math.floor(expiresAt.getTime() / 1000),
      }, { idempotencyKey: `coordinate-checkout-${input.paymentId}` });
      if (!session.url) throw new PaymentGatewayError("STRIPE_SESSION_URL_MISSING", false);
      return { id: session.id, url: session.url, expiresAt };
    } catch (error) {
      if (error instanceof PaymentGatewayError) throw error;
      throw stripeError(error);
    }
  }

  async expireCheckoutSession(sessionId: string) {
    try {
      await getStripeClient().checkout.sessions.expire(sessionId);
    } catch (error) {
      throw stripeError(error);
    }
  }
}

export type StripeWebhookMessage = {
  externalId: string;
  eventType: string;
  createdAt: Date;
  livemode: boolean;
  session: null | {
    id: string;
    status: string | null;
    paymentStatus: CheckoutPaymentStatus;
    paymentIntentId: string | null;
    amountTotal: number | null;
    currency: string | null;
    metadata: Record<string, string>;
    customer: {
      email: string | null;
      name: string | null;
      phone: string | null;
      address: Stripe.Address | null;
    };
  };
};

export function normalizeStripeWebhook(event: Stripe.Event): StripeWebhookMessage {
  const object = event.data.object;
  if (object.object !== "checkout.session") {
    return { externalId: event.id, eventType: event.type, createdAt: new Date(event.created * 1000), livemode: event.livemode, session: null };
  }
  const session = object as Stripe.Checkout.Session;
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
  return {
    externalId: event.id,
    eventType: event.type,
    createdAt: new Date(event.created * 1000),
    livemode: event.livemode,
    session: {
      id: session.id,
      status: session.status,
      paymentStatus: session.payment_status,
      paymentIntentId,
      amountTotal: session.amount_total,
      currency: session.currency,
      metadata: session.metadata ?? {},
      customer: {
        email: session.customer_details?.email ?? session.customer_email ?? null,
        name: session.customer_details?.name ?? null,
        phone: session.customer_details?.phone ?? null,
        address: session.customer_details?.address ?? null,
      },
    },
  };
}

export function verifyStripeEvent(payload: string | Buffer, signature: string) {
  return getStripeClient().webhooks.constructEventAsync(
    payload,
    signature,
    requireEnv("STRIPE_WEBHOOK_SECRET"),
  );
}
