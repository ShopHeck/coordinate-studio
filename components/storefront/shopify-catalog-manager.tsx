"use client";

import {
  ArrowRight,
  Boxes,
  Check,
  Image as ImageIcon,
  LoaderCircle,
  LockKeyhole,
  PackagePlus,
  RefreshCw,
  Ruler,
  Search,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type Connection = {
  id: string;
  shopDomain: string;
  displayName: string | null;
  status: string;
  apiVersion: string;
  lastSyncAt: string | null;
  importedCount: number;
};

type ShopifyProduct = {
  id: string;
  title: string;
  handle: string;
  status: "ACTIVE" | "ARCHIVED" | "DRAFT";
  vendor: string;
  images: Array<{ id: string; url: string; altText: string | null; width: number | null; height: number | null }>;
  variants: Array<{ id: string; title: string; price: string; sku: string }>;
};

type ImportedProduct = {
  id: string;
  externalProductId: string;
  lastSyncedAt: string;
  product: {
    id: string;
    name: string;
    status: string;
    imageUrl: string | null;
    variants: Array<{ id: string; name: string; renderStatus: string }>;
  };
};

type CatalogResponse = {
  data?: {
    products: ShopifyProduct[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
  error?: { code: string };
};

export function ShopifyCatalogManager({ configured, oauthResult, suggestedShopDomain, connections, imported }: {
  configured: boolean;
  oauthResult?: "install" | "connected" | "cancelled" | "failed";
  suggestedShopDomain?: string;
  connections: Connection[];
  imported: ImportedProduct[];
}) {
  const connection = connections.find((item) => item.shopDomain === suggestedShopDomain) ?? connections[0];
  const connectionIsActive = connection?.status === "ACTIVE";
  const needsAuthorization = Boolean(connection && !connectionIsActive);
  const connectionStatusLabel = connectionIsActive ? "Connected" : connection?.status === "REAUTH_REQUIRED" ? "Reconnect needed" : "Disconnected";
  const [products, setProducts] = useState<ShopifyProduct[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(connectionIsActive);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadCatalog = useCallback(async (query = "") => {
    if (!connectionIsActive || !connection) return;
    setLoading(true);
    setMessage(null);
    try {
      const params = new URLSearchParams({ connectionId: connection.id });
      if (query.trim()) params.set("search", query.trim());
      const response = await fetch(`/api/v1/storefront/products?${params}`, { cache: "no-store" });
      const payload = await response.json() as CatalogResponse;
      if (!response.ok || !payload.data) throw new Error(payload.error?.code ?? "CATALOG_LOAD_FAILED");
      setProducts(payload.data.products);
    } catch (error) {
      setMessage(error instanceof Error && error.message === "STOREFRONT_REAUTH_REQUIRED"
        ? "Shopify authorization expired. Reconnect this store to continue."
        : "The Shopify catalog could not be loaded. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }, [connection, connectionIsActive]);

  useEffect(() => {
    const task = window.setTimeout(() => { void loadCatalog(); }, 0);
    return () => window.clearTimeout(task);
  }, [loadCatalog]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    void loadCatalog(search);
  }

  function toggle(productId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId); else next.add(productId);
      return next;
    });
  }

  async function importProducts() {
    if (!connection || selected.size === 0) return;
    setImporting(true);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/storefront/imports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ connectionId: connection.id, productIds: [...selected], idempotencyKey: crypto.randomUUID() }),
      });
      const payload = await response.json() as { data?: { importedCount: number; failedCount: number; status: string }; error?: { code: string } };
      if (!response.ok || !payload.data) throw new Error(payload.error?.code ?? "IMPORT_FAILED");
      setMessage(`${payload.data.importedCount} product${payload.data.importedCount === 1 ? "" : "s"} imported as drafts${payload.data.failedCount ? `; ${payload.data.failedCount} need attention` : ""}.`);
      setSelected(new Set());
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      setMessage("The selected products were not fully imported. No product is published automatically; review the import status and retry safely.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="storefront-workspace">
      {oauthResult && (
        <div className={`storefront-notice ${oauthResult === "connected" ? "is-success" : oauthResult === "failed" ? "is-error" : "is-info"}`} role="status">
          {oauthResult === "connected" ? <Check aria-hidden="true" /> : oauthResult === "install" ? <ShieldCheck aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
          {oauthResult === "connected" && "Shopify connected. Choose the products you want to bring into Coordinate Studio."}
          {oauthResult === "install" && `Continue below to review product access${suggestedShopDomain ? ` for ${suggestedShopDomain}` : ""}. Shopify verifies ownership before anything is connected.`}
          {oauthResult === "cancelled" && "Nothing was connected. You can review the access request and continue whenever you’re ready."}
          {oauthResult === "failed" && "The secure connection could not be completed. Check the store address and try again."}
        </div>
      )}

      <ol className="storefront-journey" aria-label="Shopify product setup progress">
        <li className={connectionIsActive ? "is-complete" : "is-current"}>
          <span><ShoppingBag aria-hidden="true" /></span>
          <div><small>Connection</small><strong>{connectionIsActive ? "Store connected" : "Connect Shopify"}</strong></div>
        </li>
        <li className={connectionIsActive ? imported.length ? "is-complete" : "is-current" : ""}>
          <span><Boxes aria-hidden="true" /></span>
          <div><small>Selection</small><strong>Choose products</strong></div>
        </li>
        <li className={imported.length ? "is-current" : ""}>
          <span><Ruler aria-hidden="true" /></span>
          <div><small>Studio setup</small><strong>Calibrate &amp; publish</strong></div>
        </li>
      </ol>

      <section className="operator-section storefront-connect" aria-labelledby="shopify-connection-title">
        <div className="storefront-section-heading">
          <span className="storefront-icon"><ShoppingBag aria-hidden="true" /></span>
          <div>
            <p className="eyebrow">Connected storefront</p>
            <h2 id="shopify-connection-title">Bring your Shopify catalog into the studio.</h2>
            <p>Sign in through Shopify once. Coordinate Studio can read the product images and details you select, while your orders, payments, customers, and Shopify settings stay untouched.</p>
          </div>
          {connection && <span className={`connection-state is-${connection.status.toLowerCase()}`}>{connectionStatusLabel}</span>}
        </div>
        {!configured ? (
          <div className="storefront-setup-callout">
            <strong>Shopify connections are temporarily unavailable.</strong>
            <p>No changes are needed in your Shopify store. The Coordinate Studio team must finish the connection service before this button can be used.</p>
          </div>
        ) : !connection || needsAuthorization ? (
          <div className="shopify-connect-layout">
            <form className="shopify-connect-form" action="/api/v1/storefront/shopify/connect" method="post">
              <label htmlFor="shop-domain">Your Shopify store</label>
              <div>
                <input
                  id="shop-domain"
                  name="shopDomain"
                  defaultValue={connection?.shopDomain ?? suggestedShopDomain}
                  placeholder="your-store.myshopify.com"
                  autoComplete="url"
                  required
                />
                <Button type="submit" size="lg">
                  {needsAuthorization ? "Reconnect Shopify" : "Continue to Shopify"}<ArrowRight aria-hidden="true" />
                </Button>
              </div>
              <small>Enter your store name, Shopify URL, or permanent <strong>myshopify.com</strong> address. Shopify will ask you to approve read-only product access.</small>
            </form>
            <aside className="shopify-trust-card" aria-label="Shopify connection protections">
              <span><LockKeyhole aria-hidden="true" /></span>
              <div><strong>No keys to copy</strong><p>Authorization happens on Shopify. Access tokens stay encrypted on the server and never appear in your browser.</p></div>
              <div><ShieldCheck aria-hidden="true" /><p>Coordinate Studio requests product access only. It cannot change Shopify payments or order status.</p></div>
            </aside>
          </div>
        ) : (
          <div className="connected-store-summary">
            <div><span>Store</span><strong>{connection.displayName ?? connection.shopDomain}</strong><small>{connection.shopDomain}</small></div>
            <div><span>API version</span><strong>{connection.apiVersion}</strong><small>GraphQL Admin API</small></div>
            <div><span>Imported</span><strong>{connection.importedCount}</strong><small>selected products</small></div>
            <div><span>Last sync</span><strong>{connection.lastSyncAt ? new Date(connection.lastSyncAt).toLocaleDateString() : "Not yet"}</strong><small>automatic refresh after selection</small></div>
          </div>
        )}
      </section>

      {connectionIsActive && connection && (
        <section className="operator-section" aria-labelledby="shopify-products-title">
          <div className="operator-section-heading">
            <div><p className="eyebrow">Source catalog</p><h2 id="shopify-products-title">Choose products to engrave</h2></div>
            <p>Source photos are mirrored byte-for-byte into immutable storage. Nothing reaches the customer catalog until calibration is approved.</p>
          </div>
          <form className="storefront-search" onSubmit={submitSearch}>
            <label htmlFor="storefront-search">Search Shopify products</label>
            <div><Search aria-hidden="true" /><input id="storefront-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, vendor, product type, or SKU" /><Button variant="outline" type="submit">Search</Button></div>
          </form>
          {message && <p className="storefront-inline-message" role="status">{message}</p>}
          {loading ? (
            <div className="storefront-loading"><LoaderCircle className="spin" aria-hidden="true" /><span>Loading the live Shopify catalog…</span></div>
          ) : products.length === 0 ? (
            <div className="operator-empty"><ShoppingBag aria-hidden="true" /><p>No Shopify products match this search.</p></div>
          ) : (
            <div className="storefront-product-grid">
              {products.map((product) => {
                const checked = selected.has(product.id);
                const alreadyImported = imported.some((item) => item.externalProductId === product.id);
                return (
                  <label className={`storefront-product-card ${checked ? "is-selected" : ""}`} key={product.id}>
                    <input type="checkbox" checked={checked} onChange={() => toggle(product.id)} />
                    <span className="storefront-product-image">
                      {product.images[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={product.images[0].url} alt={product.images[0].altText ?? product.title} />
                      ) : <ImageIcon aria-hidden="true" />}
                      {alreadyImported && <em><Check aria-hidden="true" /> Imported</em>}
                    </span>
                    <span className="storefront-product-copy">
                      <small>{product.vendor || "Shopify product"} · {product.status.toLowerCase()}</small>
                      <strong>{product.title}</strong>
                      <span>{product.variants.length} {product.variants.length === 1 ? "variant" : "variants"} · from ${product.variants[0]?.price ?? "—"}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <div className="storefront-import-bar">
            <div><strong>{selected.size} selected</strong><span>Imported as drafts with production setup locked.</span></div>
            <Button size="lg" disabled={selected.size === 0 || importing} onClick={() => void importProducts()}>
              {importing ? <LoaderCircle className="spin" aria-hidden="true" /> : <PackagePlus aria-hidden="true" />}
              {importing ? "Importing source assets…" : "Import selected products"}
            </Button>
          </div>
        </section>
      )}

      {imported.length > 0 && (
        <section className="operator-section" aria-labelledby="imported-products-title">
          <div className="operator-section-heading">
            <div><p className="eyebrow">Studio drafts</p><h2 id="imported-products-title">Imported product readiness</h2></div>
            <p>Approve a calibrated render profile only after its overlay aligns with the real engravable surface.</p>
          </div>
          <div className="imported-product-list">
            {imported.map((item) => {
              const approved = item.product.variants.filter((variant) => variant.renderStatus === "APPROVED").length;
              return (
                <article key={item.id}>
                  <span className="imported-product-thumb">{item.product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.product.imageUrl} alt="" />
                  ) : <ImageIcon aria-hidden="true" />}</span>
                  <div><small>{item.product.status} · synced {new Date(item.lastSyncedAt).toLocaleDateString()}</small><h3>{item.product.name}</h3><p>{approved} of {item.product.variants.length} variant renders approved</p></div>
                  <span className={approved === item.product.variants.length ? "readiness-ready" : "readiness-draft"}>{approved === item.product.variants.length ? "Render ready" : "Calibration required"}</span>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
