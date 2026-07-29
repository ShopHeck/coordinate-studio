import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { getOwnedCart } from "@/lib/db/cart-repository";
import { resolveCommerceActor } from "@/lib/security/commerce-access";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET() {
  try {
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) return Response.json({ data: null, meta: { persistent: false } }, { headers });
    const actor = await resolveCommerceActor(catalog.tenant.id);
    const cart = await getOwnedCart(catalog.tenant.id, actor);
    return Response.json({ data: cart, meta: { persistent: true } }, { headers });
  } catch (error) {
    console.error("cart.read_failed", error);
    return Response.json({ error: { code: "CART_READ_FAILED" } }, { status: 503, headers });
  }
}
