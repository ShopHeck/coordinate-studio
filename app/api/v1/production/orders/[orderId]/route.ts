import { productionErrorResponse, productionResponseHeaders } from "@/lib/application/production-errors";
import { getProductionOrder } from "@/lib/db/production-repository";
import { productionAccessErrorResponse, resolveProductionActor } from "@/lib/security/production-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    const { orderId } = await context.params;
    const actor = await resolveProductionActor(request, "order:read");
    const order = await getProductionOrder(actor.tenantId, orderId);
    if (!order) return Response.json(
      { error: { code: "PRODUCTION_ORDER_NOT_FOUND", message: "The production order was not found." } },
      { status: 404, headers: productionResponseHeaders },
    );
    return Response.json({ data: order }, { headers: productionResponseHeaders });
  } catch (error) {
    const accessResponse = productionAccessErrorResponse(error, productionResponseHeaders);
    if (accessResponse) return accessResponse;
    return productionErrorResponse(error);
  }
}
