import "server-only";

import type { FulfillmentMethod } from "@prisma/client";

import {
  attachStripeCheckoutSession,
  failCheckoutPreparation,
  getOwnedPendingCheckout,
  prepareOwnedCheckout,
} from "@/lib/db/cart-repository";
import { normalizeCurrency } from "@/lib/domain/commerce/cart";
import { PaymentGatewayError, type PaymentGateway } from "@/lib/integrations/payments/gateway";
import type { CommerceActor } from "@/lib/security/commerce-access";

export class CheckoutServiceError extends Error {
  constructor(public readonly code: "PAYMENT_PROVIDER_UNAVAILABLE" | "PAYMENT_PROVIDER_UNCERTAIN" | "CHECKOUT_CANNOT_BE_CANCELLED") {
    super(code);
  }
}

function orderNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `CS-${date}-${suffix}`;
}

export async function createOwnedCheckout(input: {
  tenantId: string;
  actor: CommerceActor;
  email: string;
  fulfillmentMethod: FulfillmentMethod;
  idempotencyKey: string;
  baseUrl: string;
  gateway: PaymentGateway;
}) {
  const prepared = await prepareOwnedCheckout({
    tenantId: input.tenantId,
    actor: input.actor,
    email: input.email,
    fulfillmentMethod: input.fulfillmentMethod,
    idempotencyKey: input.idempotencyKey,
    orderNumber: orderNumber(),
  });
  if (prepared.checkoutUrl && prepared.providerSessionId) {
    return { orderId: prepared.order.id, checkoutUrl: prepared.checkoutUrl, providerSessionId: prepared.providerSessionId };
  }

  try {
    const session = await input.gateway.createCheckoutSession({
      idempotencyKey: input.idempotencyKey,
      orderId: prepared.order.id,
      orderNumber: prepared.order.number,
      paymentId: prepared.paymentId,
      tenantId: prepared.order.tenantId,
      cartId: prepared.order.cartId ?? "",
      customerEmail: input.email,
      currency: normalizeCurrency(prepared.order.currency),
      baseUrl: input.baseUrl,
      lines: prepared.order.items,
    });
    await attachStripeCheckoutSession({
      paymentId: prepared.paymentId,
      providerSessionId: session.id,
      checkoutUrl: session.url,
      expiresAt: session.expiresAt,
    });
    return { orderId: prepared.order.id, checkoutUrl: session.url, providerSessionId: session.id };
  } catch (error) {
    if (error instanceof PaymentGatewayError && error.ambiguous) {
      throw new CheckoutServiceError("PAYMENT_PROVIDER_UNCERTAIN");
    }
    await failCheckoutPreparation(prepared.paymentId, error instanceof PaymentGatewayError ? error.code : "STRIPE_NOT_CONFIGURED");
    throw new CheckoutServiceError("PAYMENT_PROVIDER_UNAVAILABLE");
  }
}

export async function cancelOwnedCheckout(input: {
  tenantId: string;
  orderId: string;
  actor: CommerceActor;
  gateway: PaymentGateway;
}) {
  const checkout = await getOwnedPendingCheckout(input.tenantId, input.orderId, input.actor);
  try {
    if (checkout.providerSessionId) await input.gateway.expireCheckoutSession(checkout.providerSessionId);
  } catch {
    throw new CheckoutServiceError("CHECKOUT_CANNOT_BE_CANCELLED");
  }
  await failCheckoutPreparation(checkout.paymentId, "customer_cancelled");
}
