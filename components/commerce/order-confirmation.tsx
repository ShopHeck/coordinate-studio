"use client";

import { CheckCircle2, Clock3, LoaderCircle, PackageCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type Order = {
  id: string;
  number: string;
  status: string;
  paymentStatus: string;
  currency: string;
  totalCents: number;
  customerEmail: string;
  placedAt: string | null;
  items: Array<{ id: string; productName: string; sku: string; quantity: number; lineTotalCents: number }>;
};

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

export function OrderConfirmation({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      const response = await fetch(`/api/v1/orders/${orderId}`, { cache: "no-store" }).catch(() => null);
      if (!active) return;
      if (!response?.ok) return setState("missing");
      const next = (await response.json() as { data: Order }).data;
      setOrder(next);
      setState("ready");
      if (next.paymentStatus === "PENDING" || next.paymentStatus === "REQUIRES_ACTION") timer = setTimeout(load, 3000);
    };
    void load();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [orderId]);

  if (state === "loading") return <div className="commerce-loading" role="status"><LoaderCircle aria-hidden="true" />Checking the signed payment result…</div>;
  if (state === "missing" || !order) return <div className="commerce-error" role="alert">This order is unavailable in the current browser or account session.</div>;

  const paid = order.paymentStatus === "SUCCEEDED";
  const failed = order.paymentStatus === "FAILED" || order.status === "CANCELLED";
  return (
    <div className="confirmation-shell" aria-live="polite">
      <div className={`confirmation-status ${paid ? "is-paid" : failed ? "is-failed" : "is-pending"}`}>
        {paid ? <CheckCircle2 aria-hidden="true" /> : failed ? <TriangleAlert aria-hidden="true" /> : <Clock3 aria-hidden="true" />}
        <div>
          <p className="eyebrow">Order {order.number}</p>
          <h2>{paid ? "Payment confirmed." : failed ? "Payment was not completed." : "Payment confirmation is processing."}</h2>
          <p>{paid ? `A receipt is associated with ${order.customerEmail}. Your immutable design snapshot is ready for production review.` : failed ? "No paid order was created. Return to your recoverable cart to try again." : "This page is waiting for Stripe’s signed webhook. It does not trust the browser redirect."}</p>
        </div>
      </div>
      <section className="confirmation-receipt" aria-label="Order receipt">
        <div><span>Item</span><span>Total</span></div>
        {order.items.map((item) => <div key={item.id}><span><strong>{item.productName}</strong><small>{item.sku} · Qty {item.quantity}</small></span><b>{money(item.lineTotalCents, order.currency)}</b></div>)}
        <div className="confirmation-total"><span>Total</span><strong>{money(order.totalCents, order.currency)}</strong></div>
      </section>
      <div className="confirmation-actions">
        {failed ? <Button asChild><Link href="/cart">Return to cart</Link></Button> : <Button asChild><Link href="/account/orders"><PackageCheck aria-hidden="true" />View orders</Link></Button>}
        <Button asChild variant="outline"><Link href="/design/new">Create another design</Link></Button>
      </div>
    </div>
  );
}
