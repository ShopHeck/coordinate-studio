// Storefront cart handoff, loaded with the lazy engine bundle.
//
// The approved line and its nested personalization fee are added in one Ajax
// request. Quantity follows the theme's own product-form quantity input. The
// fee variant and its price come from Shopify and the server's approval
// response; nothing here sets a price, and the checkout rule function
// re-checks the cart on Shopify's side.

type ApprovedCart = {
  variantId: string | number;
  properties: Record<string, string>;
  feeVariantId?: string | number | null;
};

type ThemeCartElement = HTMLElement & {
  renderContents?: (state: unknown) => void;
  getSectionsToRender?: () => Array<{ id: string }>;
};

const MAX_QUANTITY = 99;

export function formQuantity(doc: Document = document) {
  const input = doc.querySelector<HTMLInputElement>('form[action*="/cart/add"] [name="quantity"]');
  const value = Math.floor(Number(input?.value ?? 1));
  return Number.isFinite(value) && value >= 1 ? Math.min(value, MAX_QUANTITY) : 1;
}

export function cartItems(cart: ApprovedCart, quantity: number) {
  const id = Number(cart.variantId);
  const items: Array<Record<string, unknown>> = [{ id, quantity, properties: cart.properties }];
  if (cart.feeVariantId) items.push({ id: Number(cart.feeVariantId), quantity, parent_id: id });
  return items;
}

/** Dawn-family themes expose renderContents on <cart-drawer> / <cart-notification>. */
function themeCartElement(doc: Document): ThemeCartElement | null {
  const element = doc.querySelector<ThemeCartElement>("cart-drawer, cart-notification");
  return element && typeof element.renderContents === "function" && typeof element.getSectionsToRender === "function"
    ? element
    : null;
}

/**
 * Adds the approved design (and fee) to the cart. Returns "drawer" when the
 * theme's cart drawer was refreshed in place; otherwise navigates to the cart.
 */
export async function addToCart(cart: ApprovedCart, after: string | undefined) {
  const root = (self as unknown as { Shopify?: { routes?: { root?: string } } }).Shopify?.routes?.root || "/";
  const drawer = after === "cart" ? null : themeCartElement(document);
  const body: Record<string, unknown> = { items: cartItems(cart, formQuantity()) };
  if (drawer) {
    body.sections = drawer.getSectionsToRender!().map((section) => section.id);
    body.sections_url = location.pathname;
  }
  const response = await fetch(`${root}cart/add.js`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  const state = await response.json().catch(() => null) as
    | { items?: Array<{ key?: string; id?: number }>; description?: string; sections?: unknown }
    | null;
  if (!response.ok || !state) {
    throw new Error(state?.description ? `CART:${String(state.description).slice(0, 160)}` : "CART");
  }
  document.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
  if (drawer) {
    const first = state.items?.[0];
    drawer.classList.remove("is-empty");
    drawer.renderContents!({ ...state, key: first?.key, id: first?.id });
    return "drawer";
  }
  location.assign(`${root}cart`);
  return "page";
}
