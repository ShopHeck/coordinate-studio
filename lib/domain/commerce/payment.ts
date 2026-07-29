export const supportedCheckoutEvents = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
] as const;

export type SupportedCheckoutEvent = typeof supportedCheckoutEvents[number];
export type CheckoutPaymentStatus = "paid" | "unpaid" | "no_payment_required" | null;

export type CommercePaymentState = {
  paymentStatus: "PENDING" | "REQUIRES_ACTION" | "SUCCEEDED" | "FAILED" | "REFUNDED" | "PARTIALLY_REFUNDED";
  orderStatus: "PENDING_PAYMENT" | "PAID" | "CANCELLED";
  cartStatus: "ACTIVE" | "CHECKOUT_PENDING" | "CONVERTED";
};

export function isSupportedCheckoutEvent(value: string): value is SupportedCheckoutEvent {
  return supportedCheckoutEvents.includes(value as SupportedCheckoutEvent);
}

export function reduceCheckoutState(
  current: CommercePaymentState,
  eventType: SupportedCheckoutEvent,
  sessionPaymentStatus: CheckoutPaymentStatus,
): CommercePaymentState {
  if (current.paymentStatus === "SUCCEEDED" || current.orderStatus === "PAID") {
    return { paymentStatus: "SUCCEEDED", orderStatus: "PAID", cartStatus: "CONVERTED" };
  }

  const succeeded = eventType === "checkout.session.async_payment_succeeded"
    || eventType === "checkout.session.completed" && (sessionPaymentStatus === "paid" || sessionPaymentStatus === "no_payment_required");
  if (succeeded) return { paymentStatus: "SUCCEEDED", orderStatus: "PAID", cartStatus: "CONVERTED" };

  if (eventType === "checkout.session.async_payment_failed" || eventType === "checkout.session.expired") {
    return { paymentStatus: "FAILED", orderStatus: "CANCELLED", cartStatus: "ACTIVE" };
  }

  return { paymentStatus: "PENDING", orderStatus: "PENDING_PAYMENT", cartStatus: "CHECKOUT_PENDING" };
}
