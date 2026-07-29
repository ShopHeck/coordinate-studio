import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { getProductionOrder } from "@/lib/db/production-repository";
import { resolveStaffActor } from "@/lib/security/staff-access";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    const { orderId } = await context.params;
    const catalog = await getPublicCatalog();
    const actor = await resolveStaffActor(catalog.tenant.id, "order:read");
    const order = await getProductionOrder(actor.tenantId, orderId);
    if (!order) return Response.json(
      { error: { code: "PRODUCTION_ORDER_NOT_FOUND", message: "The production order was not found." } },
      { status: 404, headers: productionResponseHeaders },
    );
    return Response.json({ data: order }, { headers: productionResponseHeaders });
  } catch (error) {
    return productionErrorResponse(error);
  }
}

