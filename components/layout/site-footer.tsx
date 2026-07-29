import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div>
        <Link className="brand-lockup" href="/" aria-label="Coordinate Studio home">
          <span className="brand-mark" aria-hidden="true" />
          <span>Coordinate Studio</span>
        </Link>
        <p>Location-inspired personalization with deterministic production controls.</p>
      </div>
      <nav aria-label="Legal and support">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/data-deletion">Data requests</Link>
        <Link href="/support">Support</Link>
      </nav>
      <p>© {new Date().getFullYear()} Shop Heck LLC</p>
    </footer>
  );
}
