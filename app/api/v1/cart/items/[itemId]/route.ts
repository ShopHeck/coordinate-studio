import { z } from "zod";

import { CartRepositoryError, removeOwnedCartItem, updateOwnedCartItem } from "@/lib/db/cart-repository";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { removeCartItemSchema, updateCartItemSchema } from "@/lib/domain/commerce/cart";
import { resolveCommerceActor } from "@/lib/security/commerce-access";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };
type RouteContext = { params: Promise<{ itemId: string }> };

function repositoryError(error: CartRepositoryError) {
  const status = error.code === "CART_VERSION_CONFLICT" || error.code === "CART_CHECKOUT_PENDING" ? 409 : 404;
  return Response.json({ error: { code: error.code } }, { status, headers });
}

async function contextActor(context: RouteContext) {
  const { itemId } = await context.params;
  if (!z.string().uuid().safeParse(itemId).success) return null;
  const catalog = await getPublicCatalog();
  if (!catalog.persistent) return null;
  return { itemId, tenantId: catalog.tenant.id, actor: await resolveCommerceActor(catalog.tenant.id) };
}

export async function PATCH(request: Request, context: RouteContext) {
  const body = updateCartItemSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: { code: "INVALID_CART_UPDATE" } }, { status: 400, headers });
  try {
    const access = await contextActor(context);
    if (!access) return Response.json({ error: { code: "CART_ITEM_NOT_FOUND" } }, { status: 404, headers });
    return Response.json({ data: await updateOwnedCartItem({ ...access, ...body.data }) }, { headers });
  } catch (error) {
    if (error instanceof CartRepositoryError) return repositoryError(error);
    console.error("cart.item_update_failed", error);
    return Response.json({ error: { code: "CART_ITEM_UPDATE_FAILED" } }, { status: 503, headers });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const body = removeCartItemSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: { code: "INVALID_CART_UPDATE" } }, { status: 400, headers });
  try {
    const access = await contextActor(context);
    if (!access) return Response.json({ error: { code: "CART_ITEM_NOT_FOUND" } }, { status: 404, headers });
    return Response.json({ data: await removeOwnedCartItem({ ...access, expectedVersion: body.data.expectedVersion }) }, { headers });
  } catch (error) {
    if (error instanceof CartRepositoryError) return repositoryError(error);
    console.error("cart.item_remove_failed", error);
    return Response.json({ error: { code: "CART_ITEM_REMOVE_FAILED" } }, { status: 503, headers });
  }
}
