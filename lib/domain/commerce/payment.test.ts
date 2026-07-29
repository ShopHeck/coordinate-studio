import { describe, expect, it } from "vitest";

import { reduceCheckoutState } from "@/lib/domain/commerce/payment";

const pending = { paymentStatus: "PENDING", orderStatus: "PENDING_PAYMENT", cartStatus: "CHECKOUT_PENDING" } as const;

describe("Stripe checkout state reduction", () => {
  it("marks an immediately paid completion successful", () => {
    expect(reduceCheckoutState(pending, "checkout.session.completed", "paid")).toEqual({
      paymentStatus: "SUCCEEDED",
      orderStatus: "PAID",
      cartStatus: "CONVERTED",
    });
  });

  it("keeps delayed payment pending until an asynchronous result arrives", () => {
    expect(reduceCheckoutState(pending, "checkout.session.completed", "unpaid")).toEqual(pending);
    expect(reduceCheckoutState(pending, "checkout.session.async_payment_failed", "unpaid")).toEqual({
      paymentStatus: "FAILED",
      orderStatus: "CANCELLED",
      cartStatus: "ACTIVE",
    });
  });

  it("never lets a later failure regress a successful payment", () => {
    const succeeded = { paymentStatus: "SUCCEEDED", orderStatus: "PAID", cartStatus: "CONVERTED" } as const;
    expect(reduceCheckoutState(succeeded, "checkout.session.expired", "unpaid")).toEqual(succeeded);
  });

  it("allows a delayed success to repair an earlier failure", () => {
    const failed = { paymentStatus: "FAILED", orderStatus: "CANCELLED", cartStatus: "ACTIVE" } as const;
    expect(reduceCheckoutState(failed, "checkout.session.async_payment_succeeded", "paid")).toEqual({
      paymentStatus: "SUCCEEDED",
      orderStatus: "PAID",
      cartStatus: "CONVERTED",
    });
  });
});
