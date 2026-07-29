import Link from "next/link";

import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand-lockup" href="/" aria-label="Coordinate Studio home">
        <span className="brand-mark" aria-hidden="true" />
        <span>Coordinate Studio</span>
      </Link>
      <nav className="site-nav" aria-label="Primary navigation">
        <Link href="/products">Products</Link>
        <Link href="/dashboard">For studios</Link>
        <Link href="/account/designs">My designs</Link>
        <Link href="/cart">Cart</Link>
        <Button asChild>
          <Link href="/design/new">Create yours</Link>
        </Button>
      </nav>
    </header>
  );
}
