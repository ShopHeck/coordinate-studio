import { z } from "zod";

import { getOwnedOrder } from "@/lib/db/cart-repository";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { resolveCommerceActor } from "@/lib/security/commerce-access";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };
type RouteContext = { params: Promise<{ orderId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { orderId } = await context.params;
  if (!z.string().uuid().safeParse(orderId).success) {
    return Response.json({ error: { code: "ORDER_NOT_FOUND" } }, { status: 404, headers });
  }
  try {
    const catalog = await getPublicCatalog();
    if (!catalog.persistent) return Response.json({ error: { code: "ORDER_NOT_FOUND" } }, { status: 404, headers });
    const actor = await resolveCommerceActor(catalog.tenant.id);
    const order = await getOwnedOrder(catalog.tenant.id, orderId, actor);
    if (!order) return Response.json({ error: { code: "ORDER_NOT_FOUND" } }, { status: 404, headers });
    return Response.json({ data: order }, { headers });
  } catch (error) {
    console.error("order.read_failed", error);
    return Response.json({ error: { code: "ORDER_READ_FAILED" } }, { status: 503, headers });
  }
}
