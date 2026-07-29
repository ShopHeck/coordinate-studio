"use client";

import { ArrowRight, LoaderCircle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ProductMockup } from "@/components/product/product-mockup";
import type { CatalogVariant } from "@/lib/domain/catalog/types";

type Cart = {
  id: string;
  status: "ACTIVE" | "CHECKOUT_PENDING";
  currency: string;
  version: number;
  subtotalCents: number;
  totalCents: number;
  pendingCheckout?: { orderId: string; checkoutUrl: string | null; expiresAt: string | null } | null;
  items: Array<{
    id: string;
    designName: string;
    formattedCoordinates: string;
    productName: string;
    productSlug: string;
    productPreview: CatalogVariant["preview"];
    variantName: string;
    sku: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
    priceChanged: boolean;
  }>;
};

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

export function CartExperience() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "mutating">("loading");

  useEffect(() => {
    void fetch("/api/v1/cart").then(async (response) => {
      if (!response.ok) throw new Error("CART_READ_FAILED");
      setCart((await response.json() as { data: Cart | null }).data);
      setState("ready");
    }).catch(() => setState("error"));
  }, []);

  async function mutate(itemId: string, method: "PATCH" | "DELETE", quantity?: number) {
    if (!cart || cart.status !== "ACTIVE") return;
    setState("mutating");
    const response = await fetch(`/api/v1/cart/items/${itemId}`, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(quantity === undefined
        ? { expectedVersion: cart.version }
        : { quantity, expectedVersion: cart.version }),
    }).catch(() => null);
    if (!response?.ok) return setState("error");
    setCart((await response.json() as { data: Cart }).data);
    setState("ready");
  }

  if (state === "loading") return <div className="commerce-loading" role="status"><LoaderCircle aria-hidden="true" />Loading your private cart…</div>;
  if (state === "error") return <div className="commerce-error" role="alert">The cart changed or could not be loaded. Refresh before trying again.</div>;
  if (!cart || cart.items.length === 0) {
    return (
      <div className="commerce-empty">
        <ShoppingBag aria-hidden="true" />
        <div><h2>Your cart is waiting for a story.</h2><p>Approve a warning-free engraving design, then add that exact version here.</p></div>
        <Button asChild><Link href="/design/new">Create a design</Link></Button>
      </div>
    );
  }

  return (
    <div className="commerce-layout">
      <section className="cart-lines" aria-label="Cart items">
        {cart.status === "CHECKOUT_PENDING" && (
          <div className="checkout-pending-banner" role="status">
            <strong>A secure checkout is already open.</strong>
            <span>Prices and the approved design snapshot are locked for that attempt.</span>
            {cart.pendingCheckout?.checkoutUrl && <a href={cart.pendingCheckout.checkoutUrl}>Resume Stripe checkout <ArrowRight aria-hidden="true" /></a>}
            {cart.pendingCheckout && <Link href={`/checkout?cancelled=1&orderId=${cart.pendingCheckout.orderId}`}>Cancel and return this cart to editing</Link>}
          </div>
        )}
        {cart.items.map((item) => (
          <article className="cart-line" key={item.id}>
            <div className="cart-product-preview"><ProductMockup productSlug={item.productSlug} productName={item.productName} preview={item.productPreview} mode="cart" showDefaultEngraving={false} /></div>
            <div className="cart-line-copy">
              <span className="cart-line-kicker">Approved personalization</span>
              <h2>{item.productName}</h2>
              <p>{item.designName} · {item.variantName}</p>
              <code>{item.formattedCoordinates}</code>
              {item.priceChanged && <small>The current server price has been refreshed.</small>}
            </div>
            <div className="quantity-control" aria-label={`Quantity for ${item.productName}`}>
              <button type="button" aria-label="Decrease quantity" disabled={cart.status !== "ACTIVE" || state === "mutating" || item.quantity <= 1} onClick={() => mutate(item.id, "PATCH", item.quantity - 1)}><Minus aria-hidden="true" /></button>
              <output aria-live="polite">{item.quantity}</output>
              <button type="button" aria-label="Increase quantity" disabled={cart.status !== "ACTIVE" || state === "mutating" || item.quantity >= 10} onClick={() => mutate(item.id, "PATCH", item.quantity + 1)}><Plus aria-hidden="true" /></button>
            </div>
            <strong className="cart-line-price">{money(item.lineTotalCents, cart.currency)}</strong>
            <button className="remove-cart-line" type="button" aria-label={`Remove ${item.productName}`} disabled={cart.status !== "ACTIVE" || state === "mutating"} onClick={() => mutate(item.id, "DELETE")}><Trash2 aria-hidden="true" /></button>
          </article>
        ))}
      </section>
      <aside className="order-summary">
        <p className="eyebrow">Order summary</p>
        <h2>One last review.</h2>
        <dl><div><dt>Approved pieces</dt><dd>{cart.items.reduce((sum, item) => sum + item.quantity, 0)}</dd></div><div><dt>Subtotal</dt><dd>{money(cart.subtotalCents, cart.currency)}</dd></div><div><dt>Shipping</dt><dd>Calculated later</dd></div><div className="summary-total"><dt>Total today</dt><dd>{money(cart.totalCents, cart.currency)}</dd></div></dl>
        <Button asChild size="lg"><Link href="/checkout">Continue to secure checkout <ArrowRight aria-hidden="true" /></Link></Button>
        <p>Stripe collects payment and shipping details. Coordinate Studio confirms payment only after a signed webhook.</p>
      </aside>
    </div>
  );
}
