import { CartRepositoryError, addApprovedDesignToCart, getOrCreateOwnedCart } from "@/lib/db/cart-repository";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { addCartItemSchema } from "@/lib/domain/commerce/cart";
import { resolveCommerceActor } from "@/lib/security/commerce-access";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

function errorResponse(error: CartRepositoryError) {
  const status = error.code === "DESIGN_NOT_APPROVED" ? 422
    : error.code === "CART_CHECKOUT_PENDING" ? 409
      : error.code === "DESIGN_NOT_FOUND" || error.code === "PRODUCT_UNAVAILABLE" ? 404
        : 400;
  return Response.json({ error: { code: error.code } }, { status, headers });
}

export async function POST(request: Request) {
  const body = addCartItemSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: { code: "INVALID_CART_ITEM" } }, { status: 400, headers });
  try {
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) return Response.json({ error: { code: "DATABASE_NOT_CONFIGURED" } }, { status: 503, headers });
    const actor = await resolveCommerceActor(catalog.tenant.id, { ensureCartSession: true });
    const cart = await getOrCreateOwnedCart(catalog.tenant.id, actor);
    const updated = await addApprovedDesignToCart({
      tenantId: catalog.tenant.id,
      cartId: cart.id,
      designProjectId: body.data.designProjectId,
      actor,
    });
    return Response.json({ data: updated }, { status: 201, headers: { ...headers, location: "/cart" } });
  } catch (error) {
    if (error instanceof CartRepositoryError) return errorResponse(error);
    console.error("cart.item_add_failed", error);
    return Response.json({ error: { code: "CART_ITEM_ADD_FAILED" } }, { status: 503, headers });
  }
}
