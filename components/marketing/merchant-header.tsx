import Link from "next/link";
import { SHOPIFY_APP_STORE_URL } from "@/lib/domain/marketing/merchant-offer";
import styles from "@/components/marketing/merchant.module.css";

export function MerchantHeader() {
  return (
    <header className={styles.header}>
      <Link className="brand-lockup" href="/" aria-label="Coordinate Studio home"><span className="brand-mark" aria-hidden="true" />Coordinate Studio</Link>
      <nav aria-label="Merchant navigation">
        <Link href="/#workflow">How it works</Link>
        <Link href="/#pricing">Pricing</Link>
        <Link href="/merchant-setup">Setup guide</Link>
        <a className="button" href={SHOPIFY_APP_STORE_URL}>Install on Shopify</a>
      </nav>
    </header>
  );
}
