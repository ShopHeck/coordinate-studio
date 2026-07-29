import { ArrowRight, LockKeyhole, PackageCheck } from "lucide-react";
import Link from "next/link";

import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { Button } from "@/components/ui/button";
import { listUserOrders } from "@/lib/db/cart-repository";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { syncSupabaseUser } from "@/lib/db/user-repository";
import { getSupabaseIdentity, isSupabaseConfigured } from "@/lib/integrations/supabase/server";

export const dynamic = "force-dynamic";

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

export default async function AccountOrdersPage() {
  const configured = isSupabaseConfigured();
  const identity = configured ? await getSupabaseIdentity() : null;
  if (!identity) {
    return (
      <ScaffoldPage eyebrow="Order history" title="Track every personalized piece." description="Guest confirmations remain available through the original browser. Sign in to keep account orders together.">
        <div className="account-empty-card"><LockKeyhole aria-hidden="true" /><div><h2>{configured ? "Sign in to view orders." : "Account connection pending."}</h2><p>Only a server-validated account can load this order history.</p></div>{configured && <Button asChild><Link href="/auth/sign-in?next=/account/orders">Sign in</Link></Button>}</div>
      </ScaffoldPage>
    );
  }
  const catalog = await getPublicCatalog();
  if (!catalog.persistent) return <ScaffoldPage eyebrow="Order history" title="Database connection required." description="PostgreSQL must be connected before account orders can load." />;
  const user = await syncSupabaseUser(identity);
  const orders = await listUserOrders(catalog.tenant.id, user.id);
  return (
    <ScaffoldPage eyebrow="Order history" title="Track every personalized piece." description={`Signed in as ${identity.email}. Payment states come from verified provider events.`}>
      {orders.length === 0 ? (
        <div className="account-empty-card"><PackageCheck aria-hidden="true" /><div><h2>No account orders yet.</h2><p>Complete checkout while signed in and the order will appear here.</p></div><Button asChild><Link href="/design/new">Create a design</Link></Button></div>
      ) : (
        <div className="account-design-grid">
          {orders.map((order) => (
            <Link className="account-design-card" href={`/order/${order.id}/confirmation`} key={order.id}>
              <span className="account-design-status"><PackageCheck aria-hidden="true" />{order.paymentStatus.replaceAll("_", " ")}</span>
              <h2>{order.number}</h2>
              <p>{order.productNames.join(", ")} · {order.itemCount} item{order.itemCount === 1 ? "" : "s"}</p>
              <small>{money(order.totalCents, order.currency)} · {new Date(order.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</small>
              <ArrowRight aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </ScaffoldPage>
  );
}
