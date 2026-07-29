"use client";

import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type Cart = {
  status: "ACTIVE" | "CHECKOUT_PENDING";
  currency: string;
  totalCents: number;
  pendingCheckout: { orderId: string; checkoutUrl: string | null } | null;
  items: Array<{ id: string; productName: string; variantName: string; quantity: number; lineTotalCents: number }>;
};

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

export function CheckoutExperience({ cancelledOrderId }: { cancelledOrderId: string | null }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "submitting" | "cancelled" | "error">("loading");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID());

  useEffect(() => {
    const load = async () => {
      if (cancelledOrderId) {
        await fetch("/api/v1/checkout-sessions/cancel", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ orderId: cancelledOrderId }),
        });
      }
      const [cartResponse, sessionResponse] = await Promise.all([fetch("/api/v1/cart"), fetch("/api/v1/auth/session")]);
      if (!cartResponse.ok) throw new Error("CART_READ_FAILED");
      setCart((await cartResponse.json() as { data: Cart | null }).data);
      if (sessionResponse.ok) {
        const session = (await sessionResponse.json() as { data: { email: string | null } }).data;
        if (session.email) setEmail(session.email);
      }
      setState(cancelledOrderId ? "cancelled" : "ready");
    };
    void load().catch(() => setState("error"));
  }, [cancelledOrderId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart || cart.status !== "ACTIVE") return;
    setState("submitting");
    setErrorCode(null);
    const response = await fetch("/api/v1/checkout-sessions", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey.current },
      body: JSON.stringify({ email, fulfillmentMethod: "SHIPPING" }),
    }).catch(() => null);
    if (!response?.ok) {
      const payload = response ? await response.json().catch(() => null) as { error?: { code?: string } } | null : null;
      const code = payload?.error?.code ?? "CHECKOUT_UNAVAILABLE";
      setErrorCode(code);
      if (code !== "PAYMENT_PROVIDER_UNCERTAIN" && code !== "CART_CHECKOUT_PENDING") idempotencyKey.current = crypto.randomUUID();
      return setState("error");
    }
    const checkout = (await response.json() as { data: { checkoutUrl: string } }).data;
    window.location.assign(checkout.checkoutUrl);
  }

  if (state === "loading") return <div className="commerce-loading" role="status"><LoaderCircle aria-hidden="true" />Preparing the server-priced checkout…</div>;
  if (!cart || cart.items.length === 0) return <div className="commerce-empty"><LockKeyhole aria-hidden="true" /><div><h2>No approved pieces are ready.</h2><p>Return to the cart or create a design before starting checkout.</p></div><Button asChild><Link href="/cart">Return to cart</Link></Button></div>;

  return (
    <div className="checkout-layout">
      <form className="checkout-form" onSubmit={submit}>
        <Link className="back-link" href="/cart"><ArrowLeft aria-hidden="true" />Back to cart</Link>
        {state === "cancelled" && <div className="checkout-cancelled" role="status"><CheckCircle2 aria-hidden="true" /><span><strong>Checkout cancelled safely.</strong>Your approved cart is editable again.</span></div>}
        <p className="eyebrow">Contact</p>
        <h2>Where should the receipt go?</h2>
        <p>Stripe collects card and shipping details on its hosted page. We retain the email needed to identify this order.</p>
        <label htmlFor="checkout-email"><Mail aria-hidden="true" />Email address
          <input id="checkout-email" type="email" autoComplete="email" maxLength={320} required value={email} onChange={(event) => setEmail(event.target.value)} disabled={state === "submitting" || cart.status !== "ACTIVE"} placeholder="you@example.com" />
        </label>
        <div className="checkout-security"><ShieldCheck aria-hidden="true" /><span><strong>Webhook-confirmed payment</strong>The return page cannot mark an order paid. Only a verified Stripe event can.</span></div>
        {cart.status === "CHECKOUT_PENDING" && cart.pendingCheckout?.checkoutUrl ? (
          <Button asChild size="lg"><a href={cart.pendingCheckout.checkoutUrl}>Resume secure checkout <ArrowRight aria-hidden="true" /></a></Button>
        ) : (
          <Button type="submit" size="lg" disabled={state === "submitting" || cart.status !== "ACTIVE"}>
            <LockKeyhole aria-hidden="true" />{state === "submitting" ? "Opening Stripe…" : `Pay ${money(cart.totalCents, cart.currency)} securely`}
          </Button>
        )}
        {state === "error" && (
          <p className="field-error" role="alert">
            {errorCode === "STRIPE_NOT_CONFIGURED"
              ? "Stripe test mode is not configured in this environment. Your cart remains active."
              : errorCode === "PAYMENT_PROVIDER_UNCERTAIN"
                ? "Stripe did not confirm the request. Retry this page—the same checkout key will be reused."
                : "Checkout could not start. Your approved cart remains recoverable."}
          </p>
        )}
      </form>
      <aside className="checkout-recap">
        <p className="eyebrow">Your order</p>
        {cart.items.map((item) => <div className="checkout-recap-line" key={item.id}><span><strong>{item.productName}</strong><small>{item.variantName} · Qty {item.quantity}</small></span><b>{money(item.lineTotalCents, cart.currency)}</b></div>)}
        <div className="checkout-recap-total"><span>Total today</span><strong>{money(cart.totalCents, cart.currency)}</strong></div>
        <small>Shipping destination is collected by Stripe. Taxes and paid shipping options are not enabled in this MVP.</small>
      </aside>
    </div>
  );
}
